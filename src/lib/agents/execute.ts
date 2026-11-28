import { and, desc, eq, or, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import {
  agentExecutions,
  agents,
  approvals,
  knowledgeDocuments,
  taskEvents,
  tasks,
} from "@/db/schema";
import { completeWithAgent } from "@/lib/ai/gateway";
import { GatewayError } from "@/lib/ai/types";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import { notifyFounders } from "@/lib/notifications";
import { canTransitionTask } from "@/types/domain";

export type RunTaskResult = {
  status: "completed" | "awaiting_approval";
  executionId?: string;
  approvalId?: string;
  text?: string;
};

function addEvent(
  db: Awaited<ReturnType<typeof getDb>>,
  taskId: string,
  type: string,
  message: string,
  actorId: string | null,
) {
  return db.insert(taskEvents).values({ taskId, type, message, actorId });
}

/**
 * Execute a task through the centralized AI Gateway.
 *
 * Order of enforcement:
 *  1. task and agent must exist and the agent must not be paused/inactive;
 *  2. approval-required tasks stop and create an approval request;
 *  3. knowledge is retrieved only within the agent's authorised scope;
 *  4. every call is recorded with real provider usage (or a real failure).
 */
export async function runTask(
  taskId: string,
  actor: Pick<AuthUser, "id" | "role">,
): Promise<RunTaskResult> {
  const db = await getDb();

  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");
  if (task.status === "running") {
    throw new ApiError(409, "TASK_RUNNING", "This task is already running.");
  }
  if (task.status === "completed" || task.status === "cancelled") {
    throw new ApiError(409, "TASK_CLOSED", `A ${task.status} task cannot be executed.`);
  }
  if (!task.assignedAgentId) {
    throw new ApiError(422, "NO_AGENT", "Assign an agent before running this task.");
  }

  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.id, task.assignedAgentId))
    .limit(1);

  if (!agent) {
    throw new ApiError(422, "AGENT_NOT_FOUND", "The assigned agent no longer exists.");
  }
  if (agent.status === "inactive" || agent.status === "paused") {
    throw new ApiError(
      409,
      "AGENT_INACTIVE",
      `Agent "${agent.name}" is ${agent.status}. Activate it before running tasks.`,
    );
  }

  if (task.requiresApproval && task.approvalStatus !== "approved") {
    if (task.approvalStatus === "rejected") {
      throw new ApiError(
        409,
        "APPROVAL_REJECTED",
        "This task was rejected. Edit it or reset the approval before running.",
      );
    }

    const [existing] = await db
      .select({ id: approvals.id })
      .from(approvals)
      .where(and(eq(approvals.taskId, task.id), eq(approvals.status, "pending")))
      .limit(1);

    let approvalId = existing?.id;
    if (!approvalId) {
      const [created] = await db
        .insert(approvals)
        .values({
          taskId: task.id,
          projectId: task.projectId,
          type: "task",
          title: `Approval required: ${task.title}`,
          description:
            "This task is configured to require human approval before an agent may execute it.",
          requestedById: actor.id,
        })
        .returning({ id: approvals.id });
      approvalId = created?.id;
    }

    await db
      .update(tasks)
      .set({ status: "awaiting_approval", approvalStatus: "pending", updatedAt: new Date() })
      .where(eq(tasks.id, task.id));

    await addEvent(
      db,
      task.id,
      "approval_requested",
      "Execution paused: human approval is required.",
      actor.id,
    );

    await notifyFounders({
      title: "Task approval required",
      body: `"${task.title}" is waiting for your approval before it can run.`,
      href: "/approvals",
    });

    await recordAudit({
      actor,
      action: "task.approval_requested",
      entityType: "task",
      entityId: task.id,
      metadata: { approvalId },
    });

    return { status: "awaiting_approval", approvalId };
  }

  if (!canTransitionTask(task.status, "running")) {
    // Backlog/pending/failed tasks pass through their legal intermediate state.
    const intermediate =
      task.status === "failed"
        ? "pending"
        : task.status === "backlog" || task.status === "pending"
          ? "assigned"
          : null;

    if (!intermediate || !canTransitionTask(task.status, intermediate)) {
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `A task in "${task.status}" cannot be started.`,
      );
    }

    await db
      .update(tasks)
      .set({ status: intermediate, updatedAt: new Date() })
      .where(eq(tasks.id, task.id));
  }

  const [execution] = await db
    .insert(agentExecutions)
    .values({
      agentId: agent.id,
      taskId: task.id,
      status: "running",
      provider: agent.modelProvider,
      model: agent.modelName,
      requestMeta: { messages: 2, knowledgeEnabled: agent.canAccessKnowledge },
    })
    .returning({ id: agentExecutions.id });

  if (!execution) {
    throw new ApiError(500, "EXECUTION_FAILED", "Could not start an execution record.");
  }

  await db
    .update(tasks)
    .set({ status: "running", failureReason: null, updatedAt: new Date() })
    .where(eq(tasks.id, task.id));

  await db
    .update(agents)
    .set({ status: "working", updatedAt: new Date() })
    .where(eq(agents.id, agent.id));

  await addEvent(db, task.id, "started", "Agent execution started.", actor.id);

  let knowledgeContext = "";
  if (agent.canAccessKnowledge) {
    const scopeFilters = [
      eq(knowledgeDocuments.scope, "company"),
      and(
        eq(knowledgeDocuments.scope, "department"),
        eq(knowledgeDocuments.department, agent.department),
      ),
      eq(knowledgeDocuments.agentId, agent.id),
    ];
    if (task.projectId) {
      scopeFilters.push(eq(knowledgeDocuments.projectId, task.projectId));
    }
    if (task.clientId && agent.canAccessClientData) {
      scopeFilters.push(eq(knowledgeDocuments.clientId, task.clientId));
    }

    const documents = await db
      .select({ title: knowledgeDocuments.title, content: knowledgeDocuments.content })
      .from(knowledgeDocuments)
      .where(or(...scopeFilters))
      .orderBy(desc(knowledgeDocuments.updatedAt))
      .limit(5);

    if (documents.length > 0) {
      knowledgeContext = documents
        .map((document) => `### ${document.title}\n${document.content}`)
        .join("\n\n");
    }
  }

  const systemPrompt = [
    `You are ${agent.name}, the ${agent.role} at Nexa Labs (${agent.department}).`,
    agent.systemInstructions,
    "Operational rules:",
    "- Produce a concrete, useful deliverable for the assigned task.",
    "- Never invent facts, metrics, client communications or test results.",
    "- Do not claim that an external action was performed. You cannot execute tools.",
    "- If information is missing, state exactly what is needed.",
    agent.requiresApprovalForExternalActions
      ? "- External actions require explicit human approval and are handled outside your response."
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Task: ${task.title}`,
    `Description:\n${task.description}`,
    task.input ? `Structured input:\n${JSON.stringify(task.input, null, 2)}` : "",
    knowledgeContext
      ? `Authorised company knowledge (do not expose outside the company):\n${knowledgeContext}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const startedAt = Date.now();

  try {
    const result = await completeWithAgent(
      {
        modelProvider: agent.modelProvider,
        modelName: agent.modelName,
        temperature: agent.temperature,
        maxRetries: agent.maxRetries,
      },
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { maxTokens: 1500 },
    );

    const latencyMs = Date.now() - startedAt;

    await db
      .update(agentExecutions)
      .set({
        status: "succeeded",
        provider: result.provider,
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd: result.costUsd === null ? null : result.costUsd.toFixed(6),
        latencyMs,
        finishedAt: new Date(),
      })
      .where(eq(agentExecutions.id, execution.id));

    await db
      .update(tasks)
      .set({
        status: "completed",
        output: {
          text: result.text,
          provider: result.provider,
          model: result.model,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          costUsd: result.costUsd,
          executionId: execution.id,
        },
        failureReason: null,
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, task.id));

    await db
      .update(agents)
      .set({ status: "idle", updatedAt: new Date() })
      .where(eq(agents.id, agent.id));

    await addEvent(
      db,
      task.id,
      "completed",
      `Execution completed with ${result.provider}/${result.model} in ${latencyMs}ms.`,
      actor.id,
    );

    await recordAudit({
      actor,
      action: "task.executed",
      entityType: "task",
      entityId: task.id,
      metadata: {
        executionId: execution.id,
        agentId: agent.id,
        provider: result.provider,
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        latencyMs,
      },
    });

    return { status: "completed", executionId: execution.id, text: result.text };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const message =
      error instanceof GatewayError
        ? error.message
        : "The agent execution failed unexpectedly.";

    await db
      .update(agentExecutions)
      .set({
        status: "failed",
        latencyMs,
        error: message,
        finishedAt: new Date(),
      })
      .where(eq(agentExecutions.id, execution.id));

    await db
      .update(tasks)
      .set({
        status: "failed",
        failureReason: message,
        retryCount: sql`${tasks.retryCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, task.id));

    await db
      .update(agents)
      .set({ status: "error", updatedAt: new Date() })
      .where(eq(agents.id, agent.id));

    await addEvent(db, task.id, "failed", message, actor.id);

    await recordAudit({
      actor,
      action: "task.execution_failed",
      entityType: "task",
      entityId: task.id,
      metadata: { executionId: execution.id, agentId: agent.id, error: message },
    });

    throw new ApiError(502, "AGENT_EXECUTION_FAILED", message);
  }
}

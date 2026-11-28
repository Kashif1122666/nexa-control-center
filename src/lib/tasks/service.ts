import { and, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { agents, projects, taskEvents, tasks } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import type { TaskCreateInput } from "@/lib/validation";
import { canTransitionTask, type TaskStatus } from "@/types/domain";

export async function createTask(
  input: TaskCreateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();

  if (input.assignedAgentId) {
    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, input.assignedAgentId))
      .limit(1);
    if (!agent) throw new ApiError(422, "AGENT_NOT_FOUND", "Assigned agent not found.");
  }

  if (input.projectId) {
    const [project] = await db
      .select({ id: projects.id, clientId: projects.clientId })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1);
    if (!project) throw new ApiError(422, "PROJECT_NOT_FOUND", "Project not found.");
    input.clientId = input.clientId ?? project.clientId;
  }

  const [created] = await db
    .insert(tasks)
    .values({
      title: input.title,
      description: input.description,
      priority: input.priority,
      status: input.status,
      assignedAgentId: input.assignedAgentId ?? null,
      projectId: input.projectId ?? null,
      clientId: input.clientId ?? null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      requiresApproval: input.requiresApproval,
      approvalStatus: "not_required",
      input: input.input ?? null,
      createdById: actor.id,
    })
    .returning();

  if (!created) throw new ApiError(500, "CREATE_FAILED", "Could not create the task.");

  await db.insert(taskEvents).values({
    taskId: created.id,
    type: "created",
    message: `Task created${input.assignedAgentId ? ` and assigned to ${input.assignedAgentId}` : ""}.`,
    actorId: actor.id,
  });

  await recordAudit({
    actor,
    action: "task.create",
    entityType: "task",
    entityId: created.id,
    metadata: { title: created.title, assignedAgentId: created.assignedAgentId },
  });

  return created;
}

export async function updateTask(
  id: string,
  input: Partial<TaskCreateInput> & { status?: TaskStatus },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");

  if (input.status && input.status !== existing.status) {
    if (!canTransitionTask(existing.status, input.status)) {
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `A task cannot move from "${existing.status}" to "${input.status}".`,
      );
    }
  }

  const patch: Partial<typeof tasks.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.status !== undefined) patch.status = input.status;
  if (input.assignedAgentId !== undefined) patch.assignedAgentId = input.assignedAgentId;
  if (input.dueAt !== undefined) patch.dueAt = input.dueAt ? new Date(input.dueAt) : null;
  if (input.requiresApproval !== undefined) {
    patch.requiresApproval = input.requiresApproval;
    if (!input.requiresApproval) {
      patch.approvalStatus = "not_required";
    }
  }

  const [updated] = await db.update(tasks).set(patch).where(eq(tasks.id, id)).returning();

  await db.insert(taskEvents).values({
    taskId: id,
    type: input.status ? "status_changed" : "updated",
    message: input.status
      ? `Status changed from ${existing.status} to ${input.status}.`
      : "Task details updated.",
    actorId: actor.id,
  });

  await recordAudit({
    actor,
    action: "task.update",
    entityType: "task",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

export async function cancelTask(
  id: string,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");

  if (!canTransitionTask(existing.status, "cancelled")) {
    throw new ApiError(409, "INVALID_TRANSITION", "This task can no longer be cancelled.");
  }

  const [updated] = await db
    .update(tasks)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(eq(tasks.id, id))
    .returning();

  await db.insert(taskEvents).values({
    taskId: id,
    type: "cancelled",
    message: "Task cancelled.",
    actorId: actor.id,
  });

  await recordAudit({
    actor,
    action: "task.cancel",
    entityType: "task",
    entityId: id,
  });

  return updated;
}

export async function getTaskWithDetails(id: string) {
  const db = await getDb();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  if (!task) return null;

  const [agent] = task.assignedAgentId
    ? await db
        .select({ id: agents.id, name: agents.name, department: agents.department })
        .from(agents)
        .where(eq(agents.id, task.assignedAgentId))
        .limit(1)
    : [];

  const [project] = task.projectId
    ? await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(eq(projects.id, task.projectId))
        .limit(1)
    : [];

  const events = await db
    .select()
    .from(taskEvents)
    .where(eq(taskEvents.taskId, id))
    .orderBy(taskEvents.createdAt);

  return { task, agent: agent ?? null, project: project ?? null, events };
}

export async function findPendingTaskApproval(taskId: string) {
  const db = await getDb();
  const { approvals } = await import("@/db/schema");
  const [approval] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.taskId, taskId), eq(approvals.status, "pending")))
    .limit(1);
  return approval ?? null;
}

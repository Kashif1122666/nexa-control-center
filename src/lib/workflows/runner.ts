import { and, eq, inArray, lte, sql } from "drizzle-orm";

import { getDb, getDatabaseMode } from "@/db/client";
import {
  agents,
  approvals,
  clients,
  invoices,
  leads,
  projects,
  tasks,
  workflowRuns,
  workflows,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { notifyFounders } from "@/lib/notifications";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";

export type WorkflowRunResult = {
  runId: string;
  workflowId: string;
  status: "succeeded" | "failed";
  output?: Record<string, unknown>;
  error?: string;
  durationMs: number;
};

type Actor = Pick<AuthUser, "id" | "role"> | null;

const DAY_MS = 24 * 60 * 60 * 1000;

async function dailyCompanyReport() {
  const db = await getDb();
  const [agentCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${agents.status} in ('idle','working'))::int`,
      errors: sql<number>`count(*) filter (where ${agents.status} = 'error')::int`,
    })
    .from(agents);
  const [taskCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      open: sql<number>`count(*) filter (where ${tasks.status} not in ('completed','cancelled'))::int`,
      awaiting: sql<number>`count(*) filter (where ${tasks.status} = 'awaiting_approval')::int`,
    })
    .from(tasks);
  const [projectCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${projects.status} in ('planning','in_progress','awaiting_client'))::int`,
    })
    .from(projects);
  const [clientCount] = await db.select({ total: sql<number>`count(*)::int` }).from(clients);
  const [approvalCount] = await db
    .select({ pending: sql<number>`count(*)::int` })
    .from(approvals)
    .where(eq(approvals.status, "pending"));

  const summary = {
    agents: agentCounts ?? { total: 0, active: 0, errors: 0 },
    tasks: taskCounts ?? { total: 0, open: 0, awaiting: 0 },
    projects: projectCounts ?? { total: 0, active: 0 },
    clients: clientCount?.total ?? 0,
    pendingApprovals: approvalCount?.pending ?? 0,
    generatedAt: new Date().toISOString(),
  };

  await notifyFounders({
    title: "Daily company report",
    body: `${summary.tasks.open} open tasks · ${summary.projects.active} active projects · ${summary.pendingApprovals} approvals waiting · ${summary.agents.errors} agent errors.`,
    href: "/",
  });

  return summary;
}

async function leadFollowUpReminders() {
  const db = await getDb();
  const due = await db
    .select({
      id: leads.id,
      companyName: leads.companyName,
      status: leads.status,
      followUpAt: leads.followUpAt,
    })
    .from(leads)
    .where(
      and(
        lte(leads.followUpAt, new Date()),
        sql`${leads.status} not in ('won','lost')`,
      ),
    )
    .limit(50);

  if (due.length > 0) {
    await notifyFounders({
      title: "Lead follow-ups due",
      body: `${due.length} lead${due.length === 1 ? "" : "s"} need follow-up: ${due
        .map((lead) => lead.companyName)
        .slice(0, 5)
        .join(", ")}${due.length > 5 ? "…" : ""}.`,
      href: "/leads",
    });
  }

  return { count: due.length, leads: due };
}

async function projectDeadlineCheck() {
  const db = await getDb();
  const soon = new Date(Date.now() + 7 * DAY_MS);
  const atRisk = await db
    .select({
      id: projects.id,
      name: projects.name,
      status: projects.status,
      dueDate: projects.dueDate,
    })
    .from(projects)
    .where(
      and(
        lte(projects.dueDate, soon),
        sql`${projects.status} not in ('completed','cancelled')`,
      ),
    )
    .limit(50);

  const overdue = atRisk.filter(
    (project) => project.dueDate && project.dueDate.getTime() < Date.now(),
  );

  if (atRisk.length > 0) {
    await notifyFounders({
      title: "Project deadlines approaching",
      body: `${atRisk.length} project${atRisk.length === 1 ? "" : "s"} due within 7 days (${overdue.length} overdue).`,
      href: "/projects",
    });
  }

  return {
    count: atRisk.length,
    overdue: overdue.length,
    projects: atRisk.map((project) => ({
      id: project.id,
      name: project.name,
      dueDate: project.dueDate?.toISOString() ?? null,
    })),
  };
}

async function systemHealthCheck() {
  const db = await getDb();
  const started = performance.now();
  await db.execute(sql`select 1`);
  const databaseLatencyMs = Math.round(performance.now() - started);

  const [errorAgents] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(agents)
    .where(eq(agents.status, "error"));
  const [stuckRuns] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.status, "running"),
        lte(workflowRuns.startedAt, new Date(Date.now() - 30 * 60 * 1000)),
      ),
    );

  return {
    databaseMode: getDatabaseMode(),
    databaseLatencyMs,
    agentErrors: errorAgents?.count ?? 0,
    stuckWorkflowRuns: stuckRuns?.count ?? 0,
    checkedAt: new Date().toISOString(),
  };
}

async function overdueInvoiceCheck() {
  const db = await getDb();
  const overdue = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      total: invoices.total,
      currency: invoices.currency,
      dueDate: invoices.dueDate,
    })
    .from(invoices)
    .where(
      and(
        lte(invoices.dueDate, new Date()),
        inArray(invoices.status, ["sent", "partially_paid", "overdue"]),
      ),
    )
    .limit(100);

  if (overdue.length > 0) {
    await db
      .update(invoices)
      .set({ status: "overdue", updatedAt: new Date() })
      .where(
        inArray(
          invoices.id,
          overdue.map((invoice) => invoice.id),
        ),
      );

    await notifyFounders({
      title: "Overdue invoices",
      body: `${overdue.length} invoice${overdue.length === 1 ? "" : "s"} are past due.`,
      href: "/finance",
    });
  }

  return {
    count: overdue.length,
    invoices: overdue.map((invoice) => ({
      id: invoice.id,
      number: invoice.number,
      total: invoice.total,
      currency: invoice.currency,
    })),
  };
}

const handlers: Record<
  string,
  () => Promise<Record<string, unknown>>
> = {
  "daily-company-report": dailyCompanyReport,
  "lead-follow-up-reminders": leadFollowUpReminders,
  "project-deadline-check": projectDeadlineCheck,
  "system-health-check": systemHealthCheck,
  "overdue-invoice-check": overdueInvoiceCheck,
};

/**
 * Execute a registered workflow. Runs are persisted before and after execution so
 * a crash leaves a visible `running` record rather than silently losing work.
 */
export async function runWorkflow(
  workflowId: string,
  options: { trigger?: "manual" | "cron" | "event"; actor?: Actor } = {},
): Promise<WorkflowRunResult> {
  const db = await getDb();
  const [workflow] = await db
    .select()
    .from(workflows)
    .where(eq(workflows.id, workflowId))
    .limit(1);

  if (!workflow) {
    throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
  }
  if (!workflow.enabled) {
    throw new ApiError(409, "WORKFLOW_DISABLED", "This workflow is disabled.");
  }

  const handler = handlers[workflowId];
  if (!handler) {
    throw new ApiError(
      501,
      "WORKFLOW_NOT_IMPLEMENTED",
      "This workflow is registered but has no runner implementation.",
    );
  }

  const trigger = options.trigger ?? "manual";
  const [run] = await db
    .insert(workflowRuns)
    .values({ workflowId, status: "running", trigger })
    .returning({ id: workflowRuns.id });

  if (!run) throw new ApiError(500, "RUN_FAILED", "Could not create a workflow run.");

  const startedAt = Date.now();

  try {
    const output = await handler();
    const durationMs = Date.now() - startedAt;

    await db
      .update(workflowRuns)
      .set({
        status: "succeeded",
        output,
        durationMs,
        finishedAt: new Date(),
      })
      .where(eq(workflowRuns.id, run.id));

    await recordAudit({
      actor: options.actor ?? null,
      action: `workflow.${workflowId}.succeeded`,
      entityType: "workflow",
      entityId: workflowId,
      metadata: { runId: run.id, trigger, durationMs },
    });

    return {
      runId: run.id,
      workflowId,
      status: "succeeded",
      output,
      durationMs,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : "Workflow failed.";

    await db
      .update(workflowRuns)
      .set({
        status: "failed",
        error: message,
        durationMs,
        finishedAt: new Date(),
      })
      .where(eq(workflowRuns.id, run.id));

    await recordAudit({
      actor: options.actor ?? null,
      action: `workflow.${workflowId}.failed`,
      entityType: "workflow",
      entityId: workflowId,
      metadata: { runId: run.id, trigger, error: message },
    });

    return {
      runId: run.id,
      workflowId,
      status: "failed",
      error: message,
      durationMs,
    };
  }
}

export const implementedWorkflowIds = Object.keys(handlers);

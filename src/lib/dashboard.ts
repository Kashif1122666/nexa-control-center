import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

import { getDb, getDatabaseMode } from "@/db/client";
import {
  agentExecutions,
  agents,
  approvals,
  auditLogs,
  clients,
  expenses,
  invoices,
  notifications,
  payments,
  projects,
  tasks,
  users,
  workflowRuns,
  workflows,
} from "@/db/schema";
import { getProviderSummaries } from "@/lib/ai/registry";

export async function getDashboardData(userId: string) {
  const db = await getDb();
  const started = performance.now();
  await db.execute(sql`select 1`);
  const databaseLatencyMs = Math.round(performance.now() - started);

  const [agentCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${agents.status} in ('idle', 'working'))::int`,
      errors: sql<number>`count(*) filter (where ${agents.status} = 'error')::int`,
      paused: sql<number>`count(*) filter (where ${agents.status} = 'paused')::int`,
    })
    .from(agents);

  const [taskCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      pending: sql<number>`count(*) filter (where ${tasks.status} in ('backlog', 'pending', 'assigned'))::int`,
      running: sql<number>`count(*) filter (where ${tasks.status} = 'running')::int`,
      awaiting: sql<number>`count(*) filter (where ${tasks.status} = 'awaiting_approval')::int`,
      failed: sql<number>`count(*) filter (where ${tasks.status} = 'failed')::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'completed')::int`,
    })
    .from(tasks);

  const [projectCounts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${projects.status} in ('planning', 'in_progress', 'awaiting_client'))::int`,
      completed: sql<number>`count(*) filter (where ${projects.status} = 'completed')::int`,
    })
    .from(projects);

  const [clientCount] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(clients);

  const [revenueRow] = await db
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments);

  const [expenseRow] = await db
    .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
    .from(expenses);

  const paidTotals = db
    .select({
      invoiceId: payments.invoiceId,
      paid: sql<string>`sum(${payments.amount})`.as("paid"),
    })
    .from(payments)
    .groupBy(payments.invoiceId)
    .as("paid_totals");

  const [outstandingRow] = await db
    .select({
      total: sql<string>`coalesce(sum(greatest(${invoices.total} - coalesce(${paidTotals.paid}, 0), 0)), 0)::text`,
    })
    .from(invoices)
    .leftJoin(paidTotals, eq(paidTotals.invoiceId, invoices.id))
    .where(inArray(invoices.status, ["sent", "partially_paid", "overdue"]));

  const [approvalCount] = await db
    .select({ pending: sql<number>`count(*)::int` })
    .from(approvals)
    .where(eq(approvals.status, "pending"));

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [workflowCounts] = await db
    .select({
      running: sql<number>`count(*) filter (where ${workflowRuns.status} = 'running')::int`,
      succeeded: sql<number>`count(*) filter (where ${workflowRuns.status} = 'succeeded' and ${workflowRuns.startedAt} >= ${since})::int`,
      failed: sql<number>`count(*) filter (where ${workflowRuns.status} = 'failed' and ${workflowRuns.startedAt} >= ${since})::int`,
    })
    .from(workflowRuns);

  const [executionCounts] = await db
    .select({
      total: sql<number>`count(*) filter (where ${agentExecutions.startedAt} >= ${since})::int`,
      succeeded: sql<number>`count(*) filter (where ${agentExecutions.status} = 'succeeded' and ${agentExecutions.startedAt} >= ${since})::int`,
      failed: sql<number>`count(*) filter (where ${agentExecutions.status} = 'failed' and ${agentExecutions.startedAt} >= ${since})::int`,
      tokens: sql<number>`coalesce(sum(coalesce(${agentExecutions.inputTokens}, 0) + coalesce(${agentExecutions.outputTokens}, 0)), 0)::int`,
      cost: sql<string>`coalesce(sum(${agentExecutions.costUsd}), 0)::text`,
    })
    .from(agentExecutions);

  const recentActivity = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      actorRole: auditLogs.actorRole,
      actorName: users.name,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(8);

  const recentRuns = await db
    .select({
      id: workflowRuns.id,
      status: workflowRuns.status,
      startedAt: workflowRuns.startedAt,
      durationMs: workflowRuns.durationMs,
      error: workflowRuns.error,
      workflowName: workflows.name,
    })
    .from(workflowRuns)
    .innerJoin(workflows, eq(workflows.id, workflowRuns.workflowId))
    .orderBy(desc(workflowRuns.startedAt))
    .limit(5);

  const pendingApprovals = await db
    .select({
      id: approvals.id,
      title: approvals.title,
      type: approvals.type,
      createdAt: approvals.createdAt,
    })
    .from(approvals)
    .where(eq(approvals.status, "pending"))
    .orderBy(desc(approvals.createdAt))
    .limit(5);

  const agentErrors = await db
    .select({ id: agents.id, name: agents.name, updatedAt: agents.updatedAt })
    .from(agents)
    .where(eq(agents.status, "error"))
    .limit(5);

  const unreadNotifications = await db
    .select({
      id: notifications.id,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`))
    .orderBy(desc(notifications.createdAt))
    .limit(5);

  const providerSummaries = getProviderSummaries();

  return {
    databaseMode: getDatabaseMode(),
    databaseLatencyMs,
    agents: agentCounts ?? { total: 0, active: 0, errors: 0, paused: 0 },
    tasks:
      taskCounts ?? {
        total: 0,
        pending: 0,
        running: 0,
        awaiting: 0,
        failed: 0,
        completed: 0,
      },
    projects: projectCounts ?? { total: 0, active: 0, completed: 0 },
    clients: clientCount?.total ?? 0,
    finance: {
      revenue: revenueRow?.total ?? "0",
      expenses: expenseRow?.total ?? "0",
      outstanding: outstandingRow?.total ?? "0",
    },
    approvals: approvalCount?.pending ?? 0,
    workflows:
      workflowCounts ?? { running: 0, succeeded: 0, failed: 0 },
    executions:
      executionCounts ?? { total: 0, succeeded: 0, failed: 0, tokens: 0, cost: "0" },
    recentActivity,
    recentRuns,
    pendingApprovals,
    agentErrors,
    unreadNotifications,
    providers: providerSummaries,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export const dashboardRecentSince = (hours: number) =>
  new Date(Date.now() - hours * 60 * 60 * 1000);

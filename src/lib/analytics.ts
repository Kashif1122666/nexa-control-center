import { sql } from "drizzle-orm";

import { getDb, getDatabaseMode } from "@/db/client";
import {
  agentExecutions,
  agents,
  approvals,
  leads,
  payments,
  projects,
  tasks,
} from "@/db/schema";

export type AnalyticsData = Awaited<ReturnType<typeof getAnalyticsData>>;

export async function getAnalyticsData() {
  const db = await getDb();

  const agentsByStatus = await db
    .select({ status: agents.status, count: sql<number>`count(*)::int` })
    .from(agents)
    .groupBy(agents.status);

  const agentsByDepartment = await db
    .select({ department: agents.department, count: sql<number>`count(*)::int` })
    .from(agents)
    .groupBy(agents.department)
    .orderBy(sql`count(*) desc`);

  const tasksByStatus = await db
    .select({ status: tasks.status, count: sql<number>`count(*)::int` })
    .from(tasks)
    .groupBy(tasks.status);

  const projectsByStatus = await db
    .select({ status: projects.status, count: sql<number>`count(*)::int` })
    .from(projects)
    .groupBy(projects.status);

  const leadsByStatus = await db
    .select({
      status: leads.status,
      count: sql<number>`count(*)::int`,
      value: sql<string>`coalesce(sum(${leads.estimatedValue}), 0)::text`,
    })
    .from(leads)
    .groupBy(leads.status);

  const executionsByDay = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${agentExecutions.startedAt}), 'YYYY-MM-DD')`,
      total: sql<number>`count(*)::int`,
      succeeded: sql<number>`count(*) filter (where ${agentExecutions.status} = 'succeeded')::int`,
      failed: sql<number>`count(*) filter (where ${agentExecutions.status} = 'failed')::int`,
      tokens: sql<number>`coalesce(sum(coalesce(${agentExecutions.inputTokens}, 0) + coalesce(${agentExecutions.outputTokens}, 0)), 0)::int`,
      cost: sql<string>`coalesce(sum(${agentExecutions.costUsd}), 0)::text`,
    })
    .from(agentExecutions)
    .where(sql`${agentExecutions.startedAt} >= now() - interval '14 days'`)
    .groupBy(sql`date_trunc('day', ${agentExecutions.startedAt})`)
    .orderBy(sql`date_trunc('day', ${agentExecutions.startedAt})`);

  const revenueByMonth = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${payments.paidAt}), 'YYYY-MM')`,
      total: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
      count: sql<number>`count(*)::int`,
    })
    .from(payments)
    .where(sql`${payments.paidAt} >= now() - interval '6 months'`)
    .groupBy(sql`date_trunc('month', ${payments.paidAt})`)
    .orderBy(sql`date_trunc('month', ${payments.paidAt})`);

  const [approvalStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      approved: sql<number>`count(*) filter (where ${approvals.status} = 'approved')::int`,
      rejected: sql<number>`count(*) filter (where ${approvals.status} = 'rejected')::int`,
      pending: sql<number>`count(*) filter (where ${approvals.status} = 'pending')::int`,
      avgHours: sql<string>`coalesce(avg(extract(epoch from (${approvals.decidedAt} - ${approvals.createdAt})) / 3600), 0)::text`,
    })
    .from(approvals);

  const [executionTotals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      succeeded: sql<number>`count(*) filter (where ${agentExecutions.status} = 'succeeded')::int`,
      failed: sql<number>`count(*) filter (where ${agentExecutions.status} = 'failed')::int`,
      tokens: sql<number>`coalesce(sum(coalesce(${agentExecutions.inputTokens}, 0) + coalesce(${agentExecutions.outputTokens}, 0)), 0)::int`,
      cost: sql<string>`coalesce(sum(${agentExecutions.costUsd}), 0)::text`,
      avgLatency: sql<string>`coalesce(avg(${agentExecutions.latencyMs}), 0)::text`,
    })
    .from(agentExecutions);

  const providerUsage = await db
    .select({
      provider: agentExecutions.provider,
      count: sql<number>`count(*)::int`,
      tokens: sql<number>`coalesce(sum(coalesce(${agentExecutions.inputTokens}, 0) + coalesce(${agentExecutions.outputTokens}, 0)), 0)::int`,
    })
    .from(agentExecutions)
    .groupBy(agentExecutions.provider)
    .orderBy(sql`count(*) desc`);

  return {
    databaseMode: getDatabaseMode(),
    agentsByStatus,
    agentsByDepartment,
    tasksByStatus,
    projectsByStatus,
    leadsByStatus,
    executionsByDay,
    revenueByMonth,
    approvalStats: approvalStats ?? {
      total: 0,
      approved: 0,
      rejected: 0,
      pending: 0,
      avgHours: "0",
    },
    executionTotals: executionTotals ?? {
      total: 0,
      succeeded: 0,
      failed: 0,
      tokens: 0,
      cost: "0",
      avgLatency: "0",
    },
    providerUsage,
  };
}

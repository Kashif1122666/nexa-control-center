import { desc, eq, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import { clients, expenses, projects } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";

type Actor = Pick<AuthUser, "id" | "role">;

const BILLING_ROLES = new Set(["founder", "staff"]);

function assertCanManageBilling(actor: Actor): void {
  if (!BILLING_ROLES.has(actor.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to manage billing.");
  }
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export async function createExpense(
  input: {
    category: string;
    description: string;
    amount: number;
    incurredAt?: string | null;
    projectId?: string | null;
  },
  actor: Actor,
) {
  assertCanManageBilling(actor);
  const db = await getDb();
  const [created] = await db
    .insert(expenses)
    .values({
      category: input.category,
      description: input.description,
      amount: input.amount.toFixed(2),
      incurredAt: input.incurredAt ? new Date(input.incurredAt) : new Date(),
      projectId: input.projectId ?? null,
      createdById: actor.id,
    })
    .returning();

  await recordAudit({
    actor,
    action: "expense.create",
    entityType: "expense",
    entityId: created?.id,
    metadata: { category: input.category, amount: input.amount },
  });

  return created;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

/**
 * The whole payment model: each project is simply paid or not paid. There are
 * no invoices, partial payments, pre-payments or payment gateway.
 */
export async function getFinanceSummary() {
  const db = await getDb();

  const [expenseTotal] = await db
    .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
    .from(expenses);

  const projectRows = await db
    .select({
      project: projects,
      clientName: clients.name,
    })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .orderBy(desc(projects.updatedAt));

  const paid = projectRows.filter(({ project }) => project.paymentStatus === "paid");
  const unpaid = projectRows.filter(({ project }) => project.paymentStatus !== "paid");

  const paidValue = paid.reduce((sum, { project }) => sum + Number(project.budget ?? 0), 0);
  const unpaidValue = unpaid.reduce((sum, { project }) => sum + Number(project.budget ?? 0), 0);

  return {
    expenses: expenseTotal?.total ?? "0",
    projects: projectRows,
    paidCount: paid.length,
    unpaidCount: unpaid.length,
    paidValue: paidValue.toFixed(2),
    unpaidValue: unpaidValue.toFixed(2),
  };
}

export async function listRecentExpenses(limit = 20) {
  const db = await getDb();
  return db
    .select({ expense: expenses, projectName: projects.name })
    .from(expenses)
    .leftJoin(projects, eq(projects.id, expenses.projectId))
    .orderBy(desc(expenses.incurredAt))
    .limit(limit);
}

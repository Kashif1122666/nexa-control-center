import { eq, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import { expenses, invoiceItems, invoices, payments } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";

export async function nextInvoiceNumber(): Promise<string> {
  const db = await getDb();
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(invoices);
  const year = new Date().getFullYear();
  return `INV-${year}-${String((row?.count ?? 0) + 1).padStart(4, "0")}`;
}

export async function createInvoice(
  input: {
    clientId: string;
    projectId?: string | null;
    number?: string | null;
    status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "void";
    issueDate?: string | null;
    dueDate?: string | null;
    tax: number;
    currency: string;
    notes?: string | null;
    itemDescription: string;
    itemQuantity: number;
    itemUnitPrice: number;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const subtotal = input.itemQuantity * input.itemUnitPrice;
  const total = subtotal + input.tax;

  let number = input.number ?? (await nextInvoiceNumber());

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [existing] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(eq(invoices.number, number))
      .limit(1);
    if (!existing) break;
    number = await nextInvoiceNumber();
  }

  const [invoice] = await db
    .insert(invoices)
    .values({
      clientId: input.clientId,
      projectId: input.projectId ?? null,
      number,
      status: input.status,
      issueDate: input.issueDate ? new Date(input.issueDate) : new Date(),
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      subtotal: subtotal.toFixed(2),
      tax: input.tax.toFixed(2),
      total: total.toFixed(2),
      currency: input.currency.toUpperCase(),
      notes: input.notes ?? null,
    })
    .returning();

  if (!invoice) throw new ApiError(500, "CREATE_FAILED", "Could not create the invoice.");

  await db.insert(invoiceItems).values({
    invoiceId: invoice.id,
    description: input.itemDescription,
    quantity: input.itemQuantity.toFixed(2),
    unitPrice: input.itemUnitPrice.toFixed(2),
    amount: subtotal.toFixed(2),
  });

  await recordAudit({
    actor,
    action: "invoice.create",
    entityType: "invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number, total: invoice.total, clientId: invoice.clientId },
  });

  return invoice;
}

export async function recordPayment(
  input: {
    invoiceId: string;
    amount: number;
    method: string;
    reference?: string | null;
    paidAt?: string | null;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, input.invoiceId))
    .limit(1);

  if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");
  if (invoice.status === "void") {
    throw new ApiError(409, "INVOICE_VOID", "Payments cannot be recorded against a void invoice.");
  }

  const [payment] = await db
    .insert(payments)
    .values({
      invoiceId: invoice.id,
      amount: input.amount.toFixed(2),
      method: input.method,
      reference: input.reference ?? null,
      paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
      recordedById: actor.id,
    })
    .returning();

  const [paid] = await db
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments)
    .where(eq(payments.invoiceId, invoice.id));

  const paidTotal = Number(paid?.total ?? 0);
  const invoiceTotal = Number(invoice.total);
  const status =
    paidTotal >= invoiceTotal && invoiceTotal > 0
      ? "paid"
      : paidTotal > 0
        ? "partially_paid"
        : invoice.status;

  await db
    .update(invoices)
    .set({ status, updatedAt: new Date() })
    .where(eq(invoices.id, invoice.id));

  await recordAudit({
    actor,
    action: "payment.record",
    entityType: "invoice",
    entityId: invoice.id,
    metadata: { amount: input.amount, method: input.method, paidTotal, status },
  });

  return { payment, status, paidTotal };
}

export async function createExpense(
  input: {
    category: string;
    description: string;
    amount: number;
    incurredAt?: string | null;
    projectId?: string | null;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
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

export async function getFinanceSummary() {
  const db = await getDb();

  const [revenue] = await db
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments);
  const [expenseTotal] = await db
    .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
    .from(expenses);
  const [invoiceTotal] = await db
    .select({ total: sql<string>`coalesce(sum(${invoices.total}), 0)::text` })
    .from(invoices)
    .where(sql`${invoices.status} <> 'void'`);

  return {
    revenue: revenue?.total ?? "0",
    expenses: expenseTotal?.total ?? "0",
    invoiced: invoiceTotal?.total ?? "0",
    outstanding: (Number(invoiceTotal?.total ?? 0) - Number(revenue?.total ?? 0)).toFixed(2),
  };
}

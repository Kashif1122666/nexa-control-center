import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { getDb, type Database } from "@/db/client";
import {
  billingArrangements,
  billingEvents,
  billingMessages,
  clients,
  expenses,
  invoiceItems,
  invoices,
  milestones,
  paymentMethods,
  payments,
  projects,
  users,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import {
  centsToAmount,
  computeInvoiceTotals,
  deriveInvoiceStatus,
  lineAmountCents,
  remainingBalanceCents,
  sumReceivedCents,
  toCents,
} from "@/lib/finance/money";
import { ApiError } from "@/lib/http";
import type {
  BillingArrangementStatus,
  InvoiceKind,
  InvoiceStatus,
  PaymentStatus,
} from "@/types/domain";

type Actor = Pick<AuthUser, "id" | "role">;

const BILLING_ROLES = new Set(["founder", "staff"]);

function assertCanManageBilling(actor: Actor): void {
  if (!BILLING_ROLES.has(actor.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to manage billing.");
  }
}

/** Reversing a confirmed payment is deliberately restricted to founders. */
function assertCanReversePayment(actor: Actor): void {
  if (actor.role !== "founder") {
    throw new ApiError(403, "FORBIDDEN", "Only a founder can reverse a recorded payment.");
  }
}

/**
 * Run a unit of work inside a real database transaction.
 *
 * The cast is safe: every helper below only uses query-builder methods that the
 * database handle and its transaction handle share. It keeps the helpers typed
 * against one executor instead of duplicating them for both.
 */
async function inTransaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction((tx) => fn(tx as unknown as Database));
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; message?: string; cause?: unknown };
  if (candidate.code === "23505") return true;
  if (/duplicate key|unique constraint/i.test(candidate.message ?? "")) return true;
  return isUniqueViolation(candidate.cause);
}

const receivedPaymentTotal = sql<string>`coalesce((
  select sum(p.amount) from payments p
  where p.invoice_id = ${invoices.id} and p.status = 'received'
), 0)::text`;

// ---------------------------------------------------------------------------
// Billing timeline
// ---------------------------------------------------------------------------

type BillingEventInput = {
  clientId: string;
  projectId?: string | null;
  invoiceId?: string | null;
  paymentId?: string | null;
  arrangementId?: string | null;
  action: string;
  actor: Actor;
  previousValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  note?: string | null;
  clientVisible?: boolean;
};

async function insertBillingEvent(tx: Database, input: BillingEventInput): Promise<void> {
  await tx.insert(billingEvents).values({
    clientId: input.clientId,
    projectId: input.projectId ?? null,
    invoiceId: input.invoiceId ?? null,
    paymentId: input.paymentId ?? null,
    arrangementId: input.arrangementId ?? null,
    action: input.action,
    actorId: input.actor.id,
    actorRole: input.actor.role,
    previousValues: input.previousValues ?? null,
    newValues: input.newValues ?? null,
    note: input.note ?? null,
    clientVisible: input.clientVisible ?? false,
  });
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export async function nextInvoiceNumber(db?: Database): Promise<string> {
  const target = db ?? (await getDb());
  const [row] = await target.select({ count: sql<number>`count(*)::int` }).from(invoices);
  const year = new Date().getFullYear();
  return `INV-${year}-${String((row?.count ?? 0) + 1).padStart(4, "0")}`;
}

export type InvoiceItemInput = {
  description: string;
  quantity: number;
  unitPrice: number;
};

export type CreateInvoiceInput = {
  clientId: string;
  projectId?: string | null;
  milestoneId?: string | null;
  number?: string | null;
  status: "draft" | "sent";
  kind?: InvoiceKind;
  issueDate?: string | null;
  dueDate?: string | null;
  description?: string | null;
  paymentTerms?: string | null;
  tax: number;
  discount?: number;
  currency: string;
  notes?: string | null;
  items: InvoiceItemInput[];
};

async function resolveBillingLinks(
  db: Database,
  input: {
    clientId: string;
    projectId?: string | null;
    milestoneId?: string | null;
  },
): Promise<{ projectId: string | null; milestoneId: string | null }> {
  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, input.clientId))
    .limit(1);
  if (!client) throw new ApiError(404, "CLIENT_NOT_FOUND", "Client not found.");

  let projectId = input.projectId ?? null;
  const milestoneId = input.milestoneId ?? null;

  if (milestoneId) {
    const [milestone] = await db
      .select()
      .from(milestones)
      .where(eq(milestones.id, milestoneId))
      .limit(1);
    if (!milestone) {
      throw new ApiError(404, "MILESTONE_NOT_FOUND", "Milestone not found.");
    }
    if (projectId && milestone.projectId !== projectId) {
      throw new ApiError(
        422,
        "MILESTONE_PROJECT_MISMATCH",
        "The milestone does not belong to the selected project.",
      );
    }
    projectId = milestone.projectId;
  }

  if (projectId) {
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.clientId, input.clientId)))
      .limit(1);
    if (!project) {
      throw new ApiError(
        422,
        "PROJECT_CLIENT_MISMATCH",
        "The project does not belong to this client.",
      );
    }
  }

  return { projectId, milestoneId };
}

function normalizeCurrency(value: string): string {
  const currency = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new ApiError(422, "INVALID_CURRENCY", "Currency must be a 3-letter ISO code.");
  }
  return currency;
}

export async function createInvoice(input: CreateInvoiceInput, actor: Actor) {
  assertCanManageBilling(actor);

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ApiError(422, "INVOICE_ITEMS_REQUIRED", "An invoice needs at least one line item.");
  }
  if (input.items.length > 100) {
    throw new ApiError(422, "TOO_MANY_ITEMS", "An invoice can have at most 100 line items.");
  }
  for (const item of input.items) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new ApiError(422, "INVALID_QUANTITY", "Every line quantity must be greater than zero.");
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new ApiError(422, "INVALID_UNIT_PRICE", "Every unit price must be zero or more.");
    }
  }

  const currency = normalizeCurrency(input.currency);
  const taxCents = toCents(input.tax);
  const discountCents = toCents(input.discount ?? 0);
  if (taxCents < 0 || discountCents < 0) {
    throw new ApiError(422, "INVALID_AMOUNT", "Tax and discount cannot be negative.");
  }

  const totals = computeInvoiceTotals(input.items, {
    discountCents,
    taxCents,
  });
  if (discountCents > totals.subtotalCents) {
    throw new ApiError(422, "DISCOUNT_TOO_LARGE", "The discount cannot exceed the subtotal.");
  }

  const issueDate = input.issueDate ? new Date(input.issueDate) : new Date();
  const dueDate = input.dueDate ? new Date(input.dueDate) : null;
  if (Number.isNaN(issueDate.getTime())) {
    throw new ApiError(422, "INVALID_DATE", "The issue date is invalid.");
  }
  if (dueDate && Number.isNaN(dueDate.getTime())) {
    throw new ApiError(422, "INVALID_DATE", "The due date is invalid.");
  }
  if (dueDate && dueDate.getTime() < issueDate.getTime()) {
    throw new ApiError(422, "INVALID_DATE_RANGE", "The due date cannot be before the issue date.");
  }

  const explicitNumber = input.number?.trim() || null;
  const autoNumber = explicitNumber === null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const created = await inTransaction(async (tx) => {
        const links = await resolveBillingLinks(tx, input);
        const number = explicitNumber ?? (await nextInvoiceNumber(tx));

        const [existing] = await tx
          .select({ id: invoices.id })
          .from(invoices)
          .where(eq(invoices.number, number))
          .limit(1);
        if (existing) {
          throw new ApiError(
            409,
            "INVOICE_NUMBER_EXISTS",
            `Invoice number ${number} already exists.`,
          );
        }

        const [invoice] = await tx
          .insert(invoices)
          .values({
            clientId: input.clientId,
            projectId: links.projectId,
            milestoneId: links.milestoneId,
            number,
            status: input.status,
            kind: input.kind ?? "standard",
            issueDate,
            dueDate,
            description: input.description ?? null,
            paymentTerms: input.paymentTerms ?? null,
            subtotal: centsToAmount(totals.subtotalCents),
            discount: centsToAmount(totals.discountCents),
            tax: centsToAmount(totals.taxCents),
            total: centsToAmount(totals.totalCents),
            currency,
            notes: input.notes ?? null,
          })
          .returning();

        if (!invoice) {
          throw new ApiError(500, "CREATE_FAILED", "Could not create the invoice.");
        }

        await tx.insert(invoiceItems).values(
          input.items.map((item) => ({
            invoiceId: invoice.id,
            description: item.description,
            quantity: item.quantity.toFixed(2),
            unitPrice: item.unitPrice.toFixed(2),
            amount: centsToAmount(lineAmountCents(item.quantity, item.unitPrice)),
          })),
        );

        await insertBillingEvent(tx, {
          clientId: invoice.clientId,
          projectId: invoice.projectId,
          invoiceId: invoice.id,
          action: "invoice.created",
          actor,
          newValues: {
            number: invoice.number,
            status: invoice.status,
            total: invoice.total,
            currency: invoice.currency,
            kind: invoice.kind,
          },
          clientVisible: invoice.status !== "draft",
        });

        return invoice;
      });

      await recordAudit({
        actor,
        action: "invoice.create",
        entityType: "invoice",
        entityId: created.id,
        metadata: {
          number: created.number,
          total: created.total,
          clientId: created.clientId,
          projectId: created.projectId,
          milestoneId: created.milestoneId,
        },
      });

      return created;
    } catch (error) {
      if (autoNumber && isUniqueViolation(error) && attempt < 4) continue;
      throw error;
    }
  }

  throw new ApiError(
    409,
    "INVOICE_NUMBER_CONFLICT",
    "Could not allocate a unique invoice number. Try again.",
  );
}

export type UpdateInvoiceInput = {
  status?: "draft" | "sent" | "overdue" | "void";
  dueDate?: string | null;
  description?: string | null;
  paymentTerms?: string | null;
  notes?: string | null;
};

export async function updateInvoice(id: string, input: UpdateInvoiceInput, actor: Actor) {
  assertCanManageBilling(actor);

  const updated = await inTransaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.id, id))
      .limit(1)
      .for("update");
    if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");

    const [paidRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(eq(payments.invoiceId, id), eq(payments.status, "received")));
    const paidCents = toCents(paidRow?.total);
    const totalCents = toCents(invoice.total);

    const changes: Record<string, unknown> = {};
    const previous: Record<string, unknown> = {};

    if (input.status && input.status !== invoice.status) {
      if (input.status === "void" && paidCents > 0) {
        throw new ApiError(
          409,
          "INVOICE_HAS_PAYMENTS",
          "Reverse the recorded payments before cancelling this invoice.",
        );
      }
      if (paidCents >= totalCents && totalCents > 0 && input.status !== invoice.status) {
        throw new ApiError(
          409,
          "INVOICE_ALREADY_PAID",
          "A fully paid invoice keeps its derived status. Reverse a payment first.",
        );
      }
      if (paidCents > 0 && input.status === "draft") {
        throw new ApiError(
          409,
          "INVOICE_HAS_PAYMENTS",
          "An invoice with recorded payments cannot return to draft.",
        );
      }
      previous.status = invoice.status;
      changes.status = input.status;
    }

    if (input.dueDate !== undefined) {
      const dueDate = input.dueDate ? new Date(input.dueDate) : null;
      if (dueDate && Number.isNaN(dueDate.getTime())) {
        throw new ApiError(422, "INVALID_DATE", "The due date is invalid.");
      }
      if (dueDate && dueDate.getTime() < invoice.issueDate.getTime()) {
        throw new ApiError(
          422,
          "INVALID_DATE_RANGE",
          "The due date cannot be before the issue date.",
        );
      }
      previous.dueDate = invoice.dueDate;
      changes.dueDate = dueDate;
    }

    if (input.description !== undefined) {
      previous.description = invoice.description;
      changes.description = input.description;
    }
    if (input.paymentTerms !== undefined) {
      previous.paymentTerms = invoice.paymentTerms;
      changes.paymentTerms = input.paymentTerms;
    }
    if (input.notes !== undefined) {
      previous.notes = invoice.notes;
      changes.notes = input.notes;
    }

    if (Object.keys(changes).length === 0) return invoice;

    const [next] = await tx
      .update(invoices)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(invoices.id, id))
      .returning();

    if (!next) throw new ApiError(500, "UPDATE_FAILED", "Could not update the invoice.");

    const noteChanged = "notes" in changes;
    const clientVisible =
      changes.status !== undefined ||
      changes.dueDate !== undefined ||
      changes.description !== undefined ||
      changes.paymentTerms !== undefined;

    if (noteChanged) {
      await insertBillingEvent(tx, {
        clientId: invoice.clientId,
        projectId: invoice.projectId,
        invoiceId: invoice.id,
        action: "invoice.internal_note_updated",
        actor,
        previousValues: { notes: previous.notes },
        newValues: { notes: changes.notes },
        clientVisible: false,
      });
    }

    if (clientVisible) {
      const safePrevious = { ...previous };
      const safeChanges = { ...changes };
      delete safePrevious.notes;
      delete safeChanges.notes;

      await insertBillingEvent(tx, {
        clientId: invoice.clientId,
        projectId: invoice.projectId,
        invoiceId: invoice.id,
        action: "invoice.updated",
        actor,
        previousValues: safePrevious,
        newValues: safeChanges,
        clientVisible: true,
      });
    }

    return next;
  });

  await recordAudit({
    actor,
    action: "invoice.update",
    entityType: "invoice",
    entityId: updated.id,
    metadata: { number: updated.number, status: updated.status },
  });

  return updated;
}

// ---------------------------------------------------------------------------
// Payments (manual recording only)
// ---------------------------------------------------------------------------

export type RecordPaymentInput = {
  invoiceId: string;
  amount: number;
  currency?: string | null;
  method: string;
  reference?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  clientDescription?: string | null;
  idempotencyKey?: string | null;
};

async function recalculateInvoice(
  tx: Database,
  invoiceId: string,
  actor: Actor,
): Promise<{
  invoice: typeof invoices.$inferSelect;
  paidCents: number;
  balanceCents: number;
}> {
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .limit(1);
  if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");

  const [paidRow] = await tx
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments)
    .where(and(eq(payments.invoiceId, invoiceId), eq(payments.status, "received")));

  const paidCents = toCents(paidRow?.total);
  const totalCents = toCents(invoice.total);
  const nextStatus = deriveInvoiceStatus({
    currentStatus: invoice.status,
    totalCents,
    paidCents,
    dueDate: invoice.dueDate,
  });

  if (nextStatus !== invoice.status) {
    await tx
      .update(invoices)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(invoices.id, invoiceId));

    await insertBillingEvent(tx, {
      clientId: invoice.clientId,
      projectId: invoice.projectId,
      invoiceId,
      action: "invoice.status_changed",
      actor,
      previousValues: { status: invoice.status },
      newValues: { status: nextStatus },
      clientVisible: true,
    });
  }

  return {
    invoice: { ...invoice, status: nextStatus },
    paidCents,
    balanceCents: remainingBalanceCents(totalCents, paidCents),
  };
}

export async function recordPayment(input: RecordPaymentInput, actor: Actor) {
  assertCanManageBilling(actor);

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new ApiError(422, "INVALID_AMOUNT", "The payment amount must be greater than zero.");
  }
  const method = input.method.trim();
  if (method.length < 2) {
    throw new ApiError(422, "INVALID_METHOD", "Choose a payment method.");
  }

  const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) {
    throw new ApiError(422, "INVALID_DATE", "The received date is invalid.");
  }
  if (paidAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    throw new ApiError(422, "INVALID_DATE", "A payment cannot be received in the future.");
  }

  const reference = input.reference?.trim() || null;
  const idempotencyKey = input.idempotencyKey?.trim() || null;

  const result = await inTransaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.id, input.invoiceId))
      .limit(1)
      .for("update");
    if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");
    if (invoice.status === "void") {
      throw new ApiError(
        409,
        "INVOICE_VOID",
        "Payments cannot be recorded against a cancelled invoice.",
      );
    }

    const currency = normalizeCurrency(input.currency ?? invoice.currency);
    if (currency !== invoice.currency.toUpperCase()) {
      throw new ApiError(
        422,
        "CURRENCY_MISMATCH",
        `This invoice is in ${invoice.currency}; the payment currency must match.`,
      );
    }

    const [paidRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(eq(payments.invoiceId, invoice.id), eq(payments.status, "received")));
    const paidBefore = toCents(paidRow?.total);
    const totalCents = toCents(invoice.total);
    const remaining = remainingBalanceCents(totalCents, paidBefore);
    const amountCents = toCents(input.amount);

    if (amountCents > remaining) {
      throw new ApiError(
        409,
        "PAYMENT_EXCEEDS_BALANCE",
        `The remaining balance is ${centsToAmount(remaining)} ${invoice.currency}.`,
        { remaining: centsToAmount(remaining) },
      );
    }

    if (reference) {
      const [duplicate] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.invoiceId, invoice.id), eq(payments.reference, reference)))
        .limit(1);
      if (duplicate) {
        throw new ApiError(
          409,
          "DUPLICATE_PAYMENT",
          "A payment with this reference already exists for the invoice.",
          { paymentId: duplicate.id },
        );
      }
    }

    if (idempotencyKey) {
      const [duplicate] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.invoiceId, invoice.id),
            eq(payments.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);
      if (duplicate) {
        throw new ApiError(
          409,
          "DUPLICATE_PAYMENT",
          "This payment submission was already recorded.",
          { paymentId: duplicate.id },
        );
      }
    }

    const [payment] = await tx
      .insert(payments)
      .values({
        invoiceId: invoice.id,
        amount: centsToAmount(amountCents),
        currency,
        method,
        reference,
        status: "received",
        notes: input.notes?.trim() || null,
        clientDescription: input.clientDescription?.trim() || null,
        paidAt,
        recordedById: actor.id,
        idempotencyKey,
      })
      .returning();

    if (!payment) throw new ApiError(500, "CREATE_FAILED", "Could not record the payment.");

    const recalculated = await recalculateInvoice(tx, invoice.id, actor);

    await insertBillingEvent(tx, {
      clientId: invoice.clientId,
      projectId: invoice.projectId,
      invoiceId: invoice.id,
      paymentId: payment.id,
      action: "payment.recorded",
      actor,
      newValues: {
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method,
        reference: payment.reference,
        paidAt: payment.paidAt,
        clientDescription: payment.clientDescription,
      },
      clientVisible: true,
    });

    return {
      payment,
      status: recalculated.invoice.status,
      paidTotal: centsToAmount(recalculated.paidCents),
      balance: centsToAmount(recalculated.balanceCents),
    };
  });

  await recordAudit({
    actor,
    action: "payment.record",
    entityType: "payment",
    entityId: result.payment.id,
    metadata: {
      invoiceId: result.payment.invoiceId,
      amount: result.payment.amount,
      method: result.payment.method,
      status: result.status,
    },
  });

  return result;
}

export async function reversePayment(paymentId: string, reason: string, actor: Actor) {
  assertCanReversePayment(actor);

  const note = reason.trim();
  if (note.length < 3) {
    throw new ApiError(422, "REASON_REQUIRED", "Explain why the payment is being reversed.");
  }

  const result = await inTransaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1)
      .for("update");
    if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    if (payment.status === "reversed") {
      throw new ApiError(409, "PAYMENT_ALREADY_REVERSED", "This payment is already reversed.");
    }

    const [updated] = await tx
      .update(payments)
      .set({
        status: "reversed" satisfies PaymentStatus,
        reversedAt: new Date(),
        reversedById: actor.id,
        reversalReason: note,
      })
      .where(eq(payments.id, paymentId))
      .returning();

    const recalculated = await recalculateInvoice(tx, payment.invoiceId, actor);

    await insertBillingEvent(tx, {
      clientId: recalculated.invoice.clientId,
      projectId: recalculated.invoice.projectId,
      invoiceId: payment.invoiceId,
      paymentId: payment.id,
      action: "payment.reversed",
      actor,
      previousValues: { status: payment.status, amount: payment.amount },
      newValues: { status: "reversed" },
      note,
      clientVisible: true,
    });

    return { payment: updated, status: recalculated.invoice.status };
  });

  await recordAudit({
    actor,
    action: "payment.reverse",
    entityType: "payment",
    entityId: paymentId,
    metadata: { reason: note, status: result.status },
  });

  return result;
}

// ---------------------------------------------------------------------------
// Expenses (kept from the previous finance implementation)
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
// Overview and listings
// ---------------------------------------------------------------------------

export async function getFinanceSummary() {
  const db = await getDb();

  const invoiceRows = await db
    .select({
      id: invoices.id,
      status: invoices.status,
      total: invoices.total,
      dueDate: invoices.dueDate,
      currency: invoices.currency,
      paid: receivedPaymentTotal,
    })
    .from(invoices)
    .where(ne(invoices.status, "void"));

  const [collectedRow] = await db
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments)
    .where(eq(payments.status, "received"));
  const [expenseTotal] = await db
    .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
    .from(expenses);

  let invoicedCents = 0;
  let outstandingCents = 0;
  let overdueCents = 0;
  const now = Date.now();

  for (const row of invoiceRows) {
    const total = toCents(row.total);
    const paid = toCents(row.paid);
    const balance = remainingBalanceCents(total, paid);
    invoicedCents += total;
    outstandingCents += balance;
    if (row.status !== "draft" && balance > 0 && row.dueDate && row.dueDate.getTime() < now) {
      overdueCents += balance;
    }
  }

  const [openArrangements] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(billingArrangements)
    .where(
      inArray(billingArrangements.status, [
        "method_requested",
        "client_responded",
        "agreed",
      ]),
    );

  return {
    revenue: collectedRow?.total ?? "0",
    expenses: expenseTotal?.total ?? "0",
    invoiced: centsToAmount(invoicedCents),
    outstanding: centsToAmount(outstandingCents),
    overdue: centsToAmount(overdueCents),
    openArrangements: openArrangements?.count ?? 0,
  };
}

export type InvoiceListFilters = {
  q?: string;
  status?: string;
  clientId?: string;
  projectId?: string;
  limit?: number;
};

export async function listInvoices(filters: InvoiceListFilters = {}) {
  const db = await getDb();
  const conditions: SQL[] = [];

  if (filters.status) conditions.push(eq(invoices.status, filters.status as InvoiceStatus));
  if (filters.clientId) conditions.push(eq(invoices.clientId, filters.clientId));
  if (filters.projectId) conditions.push(eq(invoices.projectId, filters.projectId));
  if (filters.q) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(ilike(invoices.number, pattern), ilike(clients.name, pattern)) as SQL,
    );
  }

  return db
    .select({
      invoice: invoices,
      clientName: clients.name,
      projectName: projects.name,
      paid: receivedPaymentTotal,
    })
    .from(invoices)
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(invoices.createdAt))
    .limit(filters.limit ?? 100);
}

type InvoiceBalanceRow = {
  invoice: typeof invoices.$inferSelect;
  paid: string;
};

/**
 * Split invoices with an open balance into overdue and upcoming groups. Kept
 * out of the React component so page rendering stays pure.
 */
export function groupOpenBalances<T extends InvoiceBalanceRow>(rows: T[]): {
  overdue: T[];
  upcoming: T[];
} {
  const now = Date.now();
  const byDueDate = (a: T, b: T) =>
    (a.invoice.dueDate?.getTime() ?? 0) - (b.invoice.dueDate?.getTime() ?? 0);

  const open = rows.filter(
    ({ invoice, paid }) =>
      !["void", "draft"].includes(invoice.status) &&
      toCents(invoice.total) - toCents(paid) > 0,
  );

  return {
    overdue: open
      .filter(({ invoice }) => invoice.dueDate && invoice.dueDate.getTime() < now)
      .sort(byDueDate),
    upcoming: open
      .filter(({ invoice }) => invoice.dueDate && invoice.dueDate.getTime() >= now)
      .sort(byDueDate)
      .slice(0, 6),
  };
}

export async function getInvoiceDetail(invoiceId: string) {
  const db = await getDb();

  const [row] = await db
    .select({
      invoice: invoices,
      client: clients,
      projectName: projects.name,
      milestoneTitle: milestones.title,
    })
    .from(invoices)
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .leftJoin(milestones, eq(milestones.id, invoices.milestoneId))
    .where(eq(invoices.id, invoiceId))
    .limit(1);

  if (!row) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");

  const [items, paymentRows, arrangements, events, allMethods] = await Promise.all([
    db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, invoiceId))
      .orderBy(asc(invoiceItems.id)),
    db
      .select({ payment: payments, recordedByName: users.name })
      .from(payments)
      .leftJoin(users, eq(users.id, payments.recordedById))
      .where(eq(payments.invoiceId, invoiceId))
      .orderBy(desc(payments.paidAt)),
    db
      .select()
      .from(billingArrangements)
      .where(eq(billingArrangements.invoiceId, invoiceId))
      .orderBy(desc(billingArrangements.createdAt)),
    db
      .select({ event: billingEvents, actorName: users.name })
      .from(billingEvents)
      .leftJoin(users, eq(users.id, billingEvents.actorId))
      .where(eq(billingEvents.invoiceId, invoiceId))
      .orderBy(desc(billingEvents.createdAt))
      .limit(100),
    db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.name)),
  ]);

  const paidCents = sumReceivedCents(
    paymentRows.map((row) => ({
      amount: row.payment.amount,
      status: row.payment.status,
    })),
  );
  const totalCents = toCents(row.invoice.total);

  return {
    ...row,
    items,
    payments: paymentRows,
    arrangements,
    events,
    paymentMethods: allMethods,
    paidCents,
    balanceCents: remainingBalanceCents(totalCents, paidCents),
    totalCents,
  };
}

// ---------------------------------------------------------------------------
// Payment methods
// ---------------------------------------------------------------------------

export async function listPaymentMethods(options?: { activeOnly?: boolean }) {
  const db = await getDb();
  return db
    .select()
    .from(paymentMethods)
    .where(options?.activeOnly ? eq(paymentMethods.isActive, true) : undefined)
    .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.name));
}

export async function createPaymentMethod(
  input: { name: string; instructions?: string | null; sortOrder?: number },
  actor: Actor,
) {
  assertCanManageBilling(actor);
  const db = await getDb();
  const name = input.name.trim();
  if (name.length < 2) {
    throw new ApiError(422, "INVALID_NAME", "The method name is too short.");
  }

  const [existing] = await db
    .select({ id: paymentMethods.id })
    .from(paymentMethods)
    .where(sql`lower(${paymentMethods.name}) = lower(${name})`)
    .limit(1);
  if (existing) {
    throw new ApiError(409, "METHOD_EXISTS", "A payment method with this name already exists.");
  }

  try {
    const [created] = await db
      .insert(paymentMethods)
      .values({
        name,
        instructions: input.instructions?.trim() || null,
        sortOrder: input.sortOrder ?? 0,
        createdById: actor.id,
      })
      .returning();

    await recordAudit({
      actor,
      action: "payment_method.create",
      entityType: "payment_method",
      entityId: created?.id,
      metadata: { name },
    });

    return created;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "METHOD_EXISTS", "A payment method with this name already exists.");
    }
    throw error;
  }
}

export async function updatePaymentMethod(
  id: string,
  input: { name?: string; instructions?: string | null; isActive?: boolean; sortOrder?: number },
  actor: Actor,
) {
  assertCanManageBilling(actor);
  const db = await getDb();

  const [existing] = await db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.id, id))
    .limit(1);
  if (!existing) throw new ApiError(404, "METHOD_NOT_FOUND", "Payment method not found.");

  try {
    const [updated] = await db
      .update(paymentMethods)
      .set({
        name: input.name?.trim() || existing.name,
        instructions:
          input.instructions !== undefined
            ? input.instructions?.trim() || null
            : existing.instructions,
        isActive: input.isActive ?? existing.isActive,
        sortOrder: input.sortOrder ?? existing.sortOrder,
        updatedAt: new Date(),
      })
      .where(eq(paymentMethods.id, id))
      .returning();

    await recordAudit({
      actor,
      action: "payment_method.update",
      entityType: "payment_method",
      entityId: id,
      metadata: { isActive: updated?.isActive, name: updated?.name },
    });

    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "METHOD_EXISTS", "A payment method with this name already exists.");
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Billing arrangements and discussions
// ---------------------------------------------------------------------------

type OfferedMethod = { id: string; name: string; instructions?: string | null };

async function resolveOfferedMethods(
  db: Database,
  methodIds: string[],
): Promise<OfferedMethod[]> {
  const unique = Array.from(new Set(methodIds));
  if (unique.length === 0) return [];

  const rows = await db
    .select()
    .from(paymentMethods)
    .where(inArray(paymentMethods.id, unique));

  if (rows.length !== unique.length) {
    throw new ApiError(
      422,
      "UNKNOWN_PAYMENT_METHOD",
      "One of the offered payment methods does not exist.",
    );
  }
  const inactive = rows.filter((row) => !row.isActive);
  if (inactive.length > 0) {
    throw new ApiError(
      422,
      "INACTIVE_PAYMENT_METHOD",
      `The method "${inactive[0]!.name}" is inactive and cannot be offered.`,
    );
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    instructions: row.instructions,
  }));
}

export async function createArrangement(
  input: {
    clientId: string;
    projectId?: string | null;
    invoiceId?: string | null;
    milestoneId?: string | null;
    title: string;
    amount?: number | null;
    currency?: string;
    paymentTerms?: string | null;
    dueDate?: string | null;
    internalNotes?: string | null;
    offeredMethodIds?: string[];
  },
  actor: Actor,
) {
  assertCanManageBilling(actor);

  return inTransaction(async (tx) => {
    const links = await resolveBillingLinks(tx, input);

    let amount = input.amount ?? null;
    let currency = input.currency ? normalizeCurrency(input.currency) : "USD";
    let dueDate = input.dueDate ? new Date(input.dueDate) : null;
    if (dueDate && Number.isNaN(dueDate.getTime())) {
      throw new ApiError(422, "INVALID_DATE", "The due date is invalid.");
    }

    if (input.invoiceId) {
      const [invoice] = await tx
        .select()
        .from(invoices)
        .where(
          and(eq(invoices.id, input.invoiceId), eq(invoices.clientId, input.clientId)),
        )
        .limit(1);
      if (!invoice) {
        throw new ApiError(
          404,
          "INVOICE_NOT_FOUND",
          "Invoice not found for this client.",
        );
      }
      if (amount === null) {
        const [paidRow] = await tx
          .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
          .from(payments)
          .where(and(eq(payments.invoiceId, invoice.id), eq(payments.status, "received")));
        amount = Number(
          centsToAmount(
            remainingBalanceCents(toCents(invoice.total), toCents(paidRow?.total)),
          ),
        );
      }
      if (!input.currency) currency = invoice.currency;
      if (!dueDate) dueDate = invoice.dueDate;
      if (links.projectId && invoice.projectId && links.projectId !== invoice.projectId) {
        throw new ApiError(
          422,
          "PROJECT_INVOICE_MISMATCH",
          "The selected project does not match the invoice's project.",
        );
      }
      if (
        links.milestoneId &&
        invoice.milestoneId &&
        links.milestoneId !== invoice.milestoneId
      ) {
        throw new ApiError(
          422,
          "MILESTONE_INVOICE_MISMATCH",
          "The selected milestone does not match the invoice's milestone.",
        );
      }
      if (!links.projectId && invoice.projectId) links.projectId = invoice.projectId;
      if (!links.milestoneId && invoice.milestoneId) links.milestoneId = invoice.milestoneId;
    }

    const offered = await resolveOfferedMethods(tx, input.offeredMethodIds ?? []);

    const [arrangement] = await tx
      .insert(billingArrangements)
      .values({
        clientId: input.clientId,
        projectId: links.projectId,
        invoiceId: input.invoiceId ?? null,
        milestoneId: links.milestoneId,
        title: input.title.trim(),
        status: "draft",
        amount: amount === null ? null : centsToAmount(toCents(amount)),
        currency,
        paymentTerms: input.paymentTerms?.trim() || null,
        dueDate,
        offeredMethods: offered,
        internalNotes: input.internalNotes?.trim() || null,
        createdById: actor.id,
      })
      .returning();

    if (!arrangement) {
      throw new ApiError(500, "CREATE_FAILED", "Could not create the billing record.");
    }

    await insertBillingEvent(tx, {
      clientId: arrangement.clientId,
      projectId: arrangement.projectId,
      invoiceId: arrangement.invoiceId,
      arrangementId: arrangement.id,
      action: "arrangement.created",
      actor,
      newValues: { title: arrangement.title, amount: arrangement.amount, currency },
      clientVisible: false,
    });

    return arrangement;
  });
}

export type UpdateArrangementInput = {
  title?: string;
  amount?: number | null;
  currency?: string;
  paymentTerms?: string | null;
  dueDate?: string | null;
  internalNotes?: string | null;
  selectedMethodId?: string | null;
  selectedMethodLabel?: string | null;
  clientResponse?: string | null;
  offeredMethodIds?: string[];
  status?: BillingArrangementStatus;
};

export const ARRANGEMENT_TRANSITIONS: Record<
  BillingArrangementStatus,
  BillingArrangementStatus[]
> = {
  draft: ["method_requested", "client_responded", "agreed", "cancelled"],
  method_requested: ["client_responded", "agreed", "cancelled"],
  client_responded: ["agreed", "cancelled"],
  agreed: ["closed", "cancelled"],
  closed: [],
  cancelled: [],
};

export async function updateArrangement(
  id: string,
  input: UpdateArrangementInput,
  actor: Actor,
) {
  assertCanManageBilling(actor);

  const updated = await inTransaction(async (tx) => {
    const [arrangement] = await tx
      .select()
      .from(billingArrangements)
      .where(eq(billingArrangements.id, id))
      .limit(1)
      .for("update");
    if (!arrangement) {
      throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
    }
    if (arrangement.status === "closed" || arrangement.status === "cancelled") {
      throw new ApiError(
        409,
        "ARRANGEMENT_FINAL",
        "This billing record is closed and can no longer be edited.",
      );
    }

    const previous: Record<string, unknown> = {};
    const changes: Record<string, unknown> = {};

    if (input.status && input.status !== arrangement.status) {
      const allowed = ARRANGEMENT_TRANSITIONS[arrangement.status];
      if (!allowed.includes(input.status)) {
        throw new ApiError(
          409,
          "INVALID_STATUS_TRANSITION",
          `Cannot move a billing record from ${arrangement.status} to ${input.status}.`,
        );
      }
      previous.status = arrangement.status;
      changes.status = input.status;
    }

    if (input.title !== undefined) {
      previous.title = arrangement.title;
      changes.title = input.title.trim();
    }
    if (input.amount !== undefined) {
      previous.amount = arrangement.amount;
      changes.amount =
        input.amount === null ? null : centsToAmount(toCents(input.amount));
    }
    if (input.currency !== undefined) {
      previous.currency = arrangement.currency;
      changes.currency = normalizeCurrency(input.currency);
    }
    if (input.paymentTerms !== undefined) {
      previous.paymentTerms = arrangement.paymentTerms;
      changes.paymentTerms = input.paymentTerms?.trim() || null;
    }
    if (input.dueDate !== undefined) {
      const dueDate = input.dueDate ? new Date(input.dueDate) : null;
      if (dueDate && Number.isNaN(dueDate.getTime())) {
        throw new ApiError(422, "INVALID_DATE", "The due date is invalid.");
      }
      previous.dueDate = arrangement.dueDate;
      changes.dueDate = dueDate;
    }
    if (input.internalNotes !== undefined) {
      previous.internalNotes = arrangement.internalNotes;
      changes.internalNotes = input.internalNotes?.trim() || null;
    }
    if (input.selectedMethodId !== undefined) {
      previous.selectedMethodId = arrangement.selectedMethodId;
      if (input.selectedMethodId) {
        const [method] = await tx
          .select()
          .from(paymentMethods)
          .where(eq(paymentMethods.id, input.selectedMethodId))
          .limit(1);
        if (!method) {
          throw new ApiError(404, "METHOD_NOT_FOUND", "Payment method not found.");
        }
        changes.selectedMethodId = method.id;
        changes.selectedMethodLabel = method.name;
      } else {
        changes.selectedMethodId = null;
        changes.selectedMethodLabel = input.selectedMethodLabel?.trim() || null;
      }
    } else if (input.selectedMethodLabel !== undefined) {
      previous.selectedMethodLabel = arrangement.selectedMethodLabel;
      changes.selectedMethodLabel = input.selectedMethodLabel?.trim() || null;
    }
    if (input.clientResponse !== undefined) {
      previous.clientResponse = arrangement.clientResponse;
      changes.clientResponse = input.clientResponse?.trim() || null;
    }
    if (input.offeredMethodIds !== undefined) {
      const offered = await resolveOfferedMethods(tx, input.offeredMethodIds);
      previous.offeredMethods = arrangement.offeredMethods.map((method) => method.name);
      changes.offeredMethods = offered;
    }

    const nextStatus = (changes.status as BillingArrangementStatus | undefined) ?? arrangement.status;
    const nextAmount =
      "amount" in changes ? (changes.amount as string | null) : arrangement.amount;
    const nextMethodLabel =
      "selectedMethodLabel" in changes
        ? (changes.selectedMethodLabel as string | null)
        : arrangement.selectedMethodLabel;

    if (nextStatus === "agreed") {
      if (!nextMethodLabel) {
        throw new ApiError(
          422,
          "METHOD_REQUIRED",
          "Record the client's selected payment method before agreeing terms.",
        );
      }
      if (!nextAmount || toCents(nextAmount) <= 0) {
        throw new ApiError(
          422,
          "AMOUNT_REQUIRED",
          "Record the agreed amount before agreeing terms.",
        );
      }
      if (changes.status === "agreed") {
        changes.agreedAt = new Date();
      }
    }

    if (Object.keys(changes).length === 0) return arrangement;

    const [next] = await tx
      .update(billingArrangements)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(billingArrangements.id, id))
      .returning();

    if (!next) {
      throw new ApiError(500, "UPDATE_FAILED", "Could not update the billing record.");
    }

    const noteChanged = "internalNotes" in changes;
    const clientVisible = Object.keys(changes).some((key) => key !== "internalNotes");

    if (noteChanged) {
      await insertBillingEvent(tx, {
        clientId: arrangement.clientId,
        projectId: arrangement.projectId,
        invoiceId: arrangement.invoiceId,
        arrangementId: arrangement.id,
        action: "arrangement.internal_note_updated",
        actor,
        previousValues: { internalNotes: previous.internalNotes },
        newValues: { internalNotes: changes.internalNotes },
        clientVisible: false,
      });
    }

    if (clientVisible) {
      const safePrevious = { ...previous };
      const safeChanges = { ...changes };
      delete safePrevious.internalNotes;
      delete safeChanges.internalNotes;

      await insertBillingEvent(tx, {
        clientId: arrangement.clientId,
        projectId: arrangement.projectId,
        invoiceId: arrangement.invoiceId,
        arrangementId: arrangement.id,
        action: "arrangement.updated",
        actor,
        previousValues: safePrevious,
        newValues: safeChanges,
        clientVisible: true,
      });
    }

    return next;
  });

  await recordAudit({
    actor,
    action: "billing.arrangement.update",
    entityType: "billing_arrangement",
    entityId: id,
    metadata: { status: updated.status },
  });

  return updated;
}

export async function requestPaymentMethod(
  id: string,
  input: { offeredMethodIds: string[]; message?: string | null },
  actor: Actor,
) {
  assertCanManageBilling(actor);

  const arrangement = await inTransaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(billingArrangements)
      .where(eq(billingArrangements.id, id))
      .limit(1)
      .for("update");
    if (!existing) {
      throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
    }
    if (
      existing.status === "closed" ||
      existing.status === "cancelled" ||
      existing.status === "agreed"
    ) {
      throw new ApiError(
        409,
        "ARRANGEMENT_FINAL",
        "This billing record is already agreed or closed. Start a new record instead.",
      );
    }

    const offered = await resolveOfferedMethods(tx, input.offeredMethodIds);
    if (offered.length === 0) {
      throw new ApiError(
        422,
        "METHODS_REQUIRED",
        "Offer at least one payment method, or add a custom method first.",
      );
    }

    const [next] = await tx
      .update(billingArrangements)
      .set({
        status: "method_requested",
        offeredMethods: offered,
        updatedAt: new Date(),
      })
      .where(eq(billingArrangements.id, id))
      .returning();

    if (!next) {
      throw new ApiError(500, "UPDATE_FAILED", "Could not update the billing record.");
    }

    const body =
      input.message?.trim() ||
      `Please choose how you would like to pay for "${existing.title}". Select one of the offered methods, or ask us for another option.`;

    await tx.insert(billingMessages).values({
      arrangementId: id,
      authorId: actor.id,
      authorRole: "internal",
      visibility: "client",
      body,
    });

    await insertBillingEvent(tx, {
      clientId: existing.clientId,
      projectId: existing.projectId,
      invoiceId: existing.invoiceId,
      arrangementId: id,
      action: "payment_method.requested",
      actor,
      previousValues: { status: existing.status },
      newValues: {
        status: "method_requested",
        offeredMethods: offered.map((method) => method.name),
      },
      clientVisible: true,
    });

    return next;
  });

  await recordAudit({
    actor,
    action: "billing.payment_method.request",
    entityType: "billing_arrangement",
    entityId: id,
    metadata: { offered: arrangement.offeredMethods.map((method) => method.name) },
  });

  return arrangement;
}

export async function addArrangementMessage(
  id: string,
  input: { body: string; visibility: "internal" | "client" },
  actor: Actor,
) {
  assertCanManageBilling(actor);
  const db = await getDb();

  const [arrangement] = await db
    .select()
    .from(billingArrangements)
    .where(eq(billingArrangements.id, id))
    .limit(1);
  if (!arrangement) {
    throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
  }

  const [message] = await db
    .insert(billingMessages)
    .values({
      arrangementId: id,
      authorId: actor.id,
      authorRole: "internal",
      visibility: input.visibility,
      body: input.body.trim(),
    })
    .returning();

  await recordAudit({
    actor,
    action: "billing.message.create",
    entityType: "billing_arrangement",
    entityId: id,
    metadata: { visibility: input.visibility },
  });

  return message;
}

export async function listArrangements(filters: { clientId?: string; limit?: number } = {}) {
  const db = await getDb();
  return db
    .select({
      arrangement: billingArrangements,
      clientName: clients.name,
      invoiceNumber: invoices.number,
      projectName: projects.name,
    })
    .from(billingArrangements)
    .leftJoin(clients, eq(clients.id, billingArrangements.clientId))
    .leftJoin(invoices, eq(invoices.id, billingArrangements.invoiceId))
    .leftJoin(projects, eq(projects.id, billingArrangements.projectId))
    .where(filters.clientId ? eq(billingArrangements.clientId, filters.clientId) : undefined)
    .orderBy(desc(billingArrangements.updatedAt))
    .limit(filters.limit ?? 50);
}

export async function getArrangementDetail(id: string) {
  const db = await getDb();

  const [row] = await db
    .select({
      arrangement: billingArrangements,
      client: clients,
      invoice: invoices,
      projectName: projects.name,
    })
    .from(billingArrangements)
    .leftJoin(clients, eq(clients.id, billingArrangements.clientId))
    .leftJoin(invoices, eq(invoices.id, billingArrangements.invoiceId))
    .leftJoin(projects, eq(projects.id, billingArrangements.projectId))
    .where(eq(billingArrangements.id, id))
    .limit(1);

  if (!row) {
    throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
  }

  const [messages, events, methods] = await Promise.all([
    db
      .select({ message: billingMessages, authorName: users.name })
      .from(billingMessages)
      .leftJoin(users, eq(users.id, billingMessages.authorId))
      .where(eq(billingMessages.arrangementId, id))
      .orderBy(asc(billingMessages.createdAt)),
    db
      .select({ event: billingEvents, actorName: users.name })
      .from(billingEvents)
      .leftJoin(users, eq(users.id, billingEvents.actorId))
      .where(eq(billingEvents.arrangementId, id))
      .orderBy(desc(billingEvents.createdAt))
      .limit(100),
    listPaymentMethods(),
  ]);

  return { ...row, messages, events, paymentMethods: methods };
}

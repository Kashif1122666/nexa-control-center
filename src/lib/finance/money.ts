import type { InvoiceStatus } from "@/types/domain";

/**
 * Money is stored as PostgreSQL `numeric` strings but every calculation is done
 * in integer cents. Binary floating point would make invoice totals and
 * balances drift by a cent after a few operations.
 */

export function toCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const numeric = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function centsToAmount(cents: number): string {
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** A line amount is rounded to the nearest cent, exactly like the stored total. */
export function lineAmountCents(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return Math.round(quantity * unitPrice * 100);
}

export type InvoiceLineInput = { quantity: number; unitPrice: number };

export type InvoiceTotals = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

/**
 * The server is the only source of invoice totals. Client-submitted subtotal or
 * total values are ignored; only line inputs, discount and tax are accepted.
 */
export function computeInvoiceTotals(
  lines: InvoiceLineInput[],
  options?: { discountCents?: number; taxCents?: number },
): InvoiceTotals {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + lineAmountCents(line.quantity, line.unitPrice),
    0,
  );
  const discountCents = Math.min(
    Math.max(0, Math.round(options?.discountCents ?? 0)),
    subtotalCents,
  );
  const taxCents = Math.max(0, Math.round(options?.taxCents ?? 0));
  const totalCents = subtotalCents - discountCents + taxCents;

  return { subtotalCents, discountCents, taxCents, totalCents };
}

/** Only payments with status `received` count. Reversed payments stay in history. */
export function sumReceivedCents(
  payments: Array<{ amount: string | number; status?: string | null }>,
): number {
  return payments.reduce(
    (sum, payment) =>
      payment.status === "reversed" ? sum : sum + toCents(payment.amount),
    0,
  );
}

export function remainingBalanceCents(totalCents: number, paidCents: number): number {
  return Math.max(0, totalCents - paidCents);
}

/**
 * Derive the stored invoice status from real payments.
 *
 * - `void` (cancelled) is terminal and never overwritten.
 * - A fully paid invoice is `paid`.
 * - A partly paid invoice is `overdue` when its due date has passed, otherwise
 *   `partially_paid`.
 * - An unpaid invoice keeps `draft`, otherwise becomes `overdue` past its due
 *   date, or falls back to `sent`.
 */
export function deriveInvoiceStatus(input: {
  currentStatus: InvoiceStatus;
  totalCents: number;
  paidCents: number;
  dueDate: Date | string | null | undefined;
  now?: Date;
}): InvoiceStatus {
  const { currentStatus, totalCents, paidCents } = input;
  if (currentStatus === "void") return "void";
  if (totalCents > 0 && paidCents >= totalCents) return "paid";

  const now = input.now ?? new Date();
  const due = input.dueDate ? new Date(input.dueDate) : null;
  const pastDue =
    due !== null && !Number.isNaN(due.getTime()) && due.getTime() < now.getTime();

  if (paidCents > 0) return pastDue ? "overdue" : "partially_paid";
  if (currentStatus === "draft") return "draft";
  if (pastDue) return "overdue";
  if (
    currentStatus === "overdue" ||
    currentStatus === "partially_paid" ||
    currentStatus === "paid"
  ) {
    return "sent";
  }
  return currentStatus;
}

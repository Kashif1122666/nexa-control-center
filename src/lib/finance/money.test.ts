import { describe, expect, it } from "vitest";

import {
  centsToAmount,
  computeInvoiceTotals,
  deriveInvoiceStatus,
  lineAmountCents,
  remainingBalanceCents,
  sumReceivedCents,
  toCents,
} from "@/lib/finance/money";

describe("money helpers", () => {
  it("converts between numeric strings and integer cents without drift", () => {
    expect(toCents("0.1")).toBe(10);
    expect(toCents("1234.56")).toBe(123456);
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(null)).toBe(0);
    expect(toCents(undefined)).toBe(0);
    expect(centsToAmount(1999)).toBe("19.99");
    expect(centsToAmount(5)).toBe("0.05");
    expect(centsToAmount(0)).toBe("0.00");
  });

  it("rounds each line to the nearest cent", () => {
    expect(lineAmountCents(3, 0.1)).toBe(30);
    expect(lineAmountCents(1.5, 19.99)).toBe(2999); // 29.985 -> 29.99
    expect(lineAmountCents(0, 100)).toBe(0);
  });

  it("computes subtotal, discount and tax on the server", () => {
    const totals = computeInvoiceTotals(
      [
        { quantity: 2, unitPrice: 100 },
        { quantity: 1, unitPrice: 49.99 },
      ],
      { discountCents: 1000, taxCents: 5000 },
    );

    expect(totals.subtotalCents).toBe(24999);
    expect(totals.discountCents).toBe(1000);
    expect(totals.taxCents).toBe(5000);
    expect(totals.totalCents).toBe(28999);
  });

  it("never lets a discount exceed the subtotal", () => {
    const totals = computeInvoiceTotals([{ quantity: 1, unitPrice: 10 }], {
      discountCents: 9999,
    });
    expect(totals.discountCents).toBe(1000);
    expect(totals.totalCents).toBe(0);
  });

  it("counts only received payments and computes the remaining balance", () => {
    const paid = sumReceivedCents([
      { amount: "100.00", status: "received" },
      { amount: "50.50", status: "received" },
      { amount: "999.00", status: "reversed" },
    ]);
    expect(paid).toBe(15050);
    expect(remainingBalanceCents(20000, paid)).toBe(4950);
    expect(remainingBalanceCents(10000, 12000)).toBe(0);
  });
});

describe("deriveInvoiceStatus", () => {
  const now = new Date("2026-06-15T12:00:00Z");

  it("keeps drafts as drafts", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "draft",
        totalCents: 10000,
        paidCents: 0,
        dueDate: "2026-06-01",
        now,
      }),
    ).toBe("draft");
  });

  it("marks an unpaid sent invoice overdue after its due date", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "sent",
        totalCents: 10000,
        paidCents: 0,
        dueDate: "2026-06-01",
        now,
      }),
    ).toBe("overdue");
  });

  it("distinguishes partial payments from full payments", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "sent",
        totalCents: 10000,
        paidCents: 4000,
        dueDate: "2026-07-01",
        now,
      }),
    ).toBe("partially_paid");

    expect(
      deriveInvoiceStatus({
        currentStatus: "partially_paid",
        totalCents: 10000,
        paidCents: 10000,
        dueDate: "2026-07-01",
        now,
      }),
    ).toBe("paid");
  });

  it("marks a partly paid invoice overdue when past due", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "partially_paid",
        totalCents: 10000,
        paidCents: 4000,
        dueDate: "2026-06-01",
        now,
      }),
    ).toBe("overdue");
  });

  it("never overwrites a cancelled (void) invoice", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "void",
        totalCents: 10000,
        paidCents: 10000,
        dueDate: null,
        now,
      }),
    ).toBe("void");
  });

  it("falls back to sent when a reversal removes all payments", () => {
    expect(
      deriveInvoiceStatus({
        currentStatus: "paid",
        totalCents: 10000,
        paidCents: 0,
        dueDate: "2026-07-01",
        now,
      }),
    ).toBe("sent");
  });
});

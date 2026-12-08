import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { getDb } from "@/db/client";
import {
  auditLogs,
  billingArrangements,
  billingEvents,
  clients,
  invoices,
  paymentMethods,
  payments,
  projects,
  users,
} from "@/db/schema";
import {
  addArrangementMessage,
  createArrangement,
  createInvoice,
  getArrangementDetail,
  getInvoiceDetail,
  listPaymentMethods,
  recordPayment,
  requestPaymentMethod,
  reversePayment,
  updateArrangement,
  updateInvoice,
} from "@/lib/finance/service";
import {
  addPortalArrangementMessage,
  getPortalArrangement,
  getPortalInvoiceDetail,
  respondToPortalArrangement,
} from "@/lib/portal/billing";

process.env.PGLITE_DATA_DIR = "memory://";
process.env.SEED_DEMO_DATA = "true";
process.env.FOUNDER_PASSWORD = "integration-founder-password";
process.env.DEMO_CLIENT_PASSWORD = "integration-client-password";

type Database = Awaited<ReturnType<typeof getDb>>;
type Founder = typeof users.$inferSelect;
type Client = typeof clients.$inferSelect;

let db: Database;
let founder: Founder;
let staff: Founder;
let clientUser: Founder;
let demoClient: Client;
let otherClient: Client;
let demoProject: typeof projects.$inferSelect;
let mainInvoice: typeof invoices.$inferSelect;
let firstPaymentId: string;

const dueSoon = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

beforeAll(async () => {
  db = await getDb();

  const [founderRow] = await db
    .select()
    .from(users)
    .where(eq(users.role, "founder"))
    .limit(1);
  const [clientRow] = await db
    .select()
    .from(clients)
    .where(eq(clients.email, "ops@northwind.example"))
    .limit(1);
  const [clientAccount] = await db
    .select()
    .from(users)
    .where(and(eq(users.role, "client"), eq(users.clientId, clientRow?.id ?? "")))
    .limit(1);
  const [projectRow] = await db
    .select()
    .from(projects)
    .where(eq(projects.clientId, clientRow?.id ?? ""))
    .limit(1);

  if (!founderRow || !clientRow || !clientAccount || !projectRow) {
    throw new Error("Integration database was not seeded as expected.");
  }

  founder = founderRow;
  clientUser = clientAccount;
  demoClient = clientRow;
  demoProject = projectRow;

  const [staffRow] = await db
    .insert(users)
    .values({
      email: "integration-staff@example.test",
      name: "Integration Staff",
      passwordHash: "not-used-for-login",
      role: "staff",
    })
    .returning();
  staff = staffRow!;

  const [other] = await db
    .insert(clients)
    .values({ name: "Isolation Test Client", status: "active" })
    .returning();
  otherClient = other!;
});

describe("invoice creation and calculations", () => {
  it("computes totals on the server from line items, discount and tax", async () => {
    mainInvoice = await createInvoice(
      {
        clientId: demoClient.id,
        projectId: demoProject.id,
        status: "sent",
        kind: "milestone",
        currency: "usd",
        tax: 50,
        discount: 10,
        notes: "INTERNAL-ONLY-NOTE",
        dueDate: dueSoon(),
        items: [
          { description: "Design work", quantity: 2, unitPrice: 100 },
          { description: "Hosting", quantity: 1, unitPrice: 49.99 },
        ],
      },
      founder,
    );

    expect(mainInvoice.subtotal).toBe("249.99");
    expect(mainInvoice.discount).toBe("10.00");
    expect(mainInvoice.tax).toBe("50.00");
    expect(mainInvoice.total).toBe("289.99");
    expect(mainInvoice.currency).toBe("USD");
    expect(mainInvoice.status).toBe("sent");
  });

  it("rejects a project that belongs to another client", async () => {
    const [foreignProject] = await db
      .insert(projects)
      .values({
        clientId: otherClient.id,
        name: "Foreign project",
        serviceType: "Consulting",
        description: "Belongs to another tenant.",
      })
      .returning();

    await expect(
      createInvoice(
        {
          clientId: demoClient.id,
          projectId: foreignProject!.id,
          status: "draft",
          tax: 0,
          currency: "USD",
          items: [{ description: "Work", quantity: 1, unitPrice: 10 }],
        },
        founder,
      ),
    ).rejects.toMatchObject({ code: "PROJECT_CLIENT_MISMATCH" });
  });

  it("rejects a duplicate explicit invoice number", async () => {
    await expect(
      createInvoice(
        {
          clientId: demoClient.id,
          number: mainInvoice.number,
          status: "draft",
          tax: 0,
          currency: "USD",
          items: [{ description: "Work", quantity: 1, unitPrice: 10 }],
        },
        founder,
      ),
    ).rejects.toMatchObject({ code: "INVOICE_NUMBER_EXISTS" });
  });
});

describe("manual payment recording", () => {
  it("records a partial payment and updates the derived status", async () => {
    const result = await recordPayment(
      {
        invoiceId: mainInvoice.id,
        amount: 100,
        method: "bank_transfer",
        reference: "TEST-PARTIAL-1",
        notes: "INTERNAL PAYMENT NOTE",
        clientDescription: "Received with thanks",
      },
      founder,
    );

    firstPaymentId = result.payment.id;
    expect(result.status).toBe("partially_paid");
    expect(result.paidTotal).toBe("100.00");
    expect(result.balance).toBe("189.99");

    const detail = await getInvoiceDetail(mainInvoice.id);
    expect(detail.paidCents).toBe(10000);
    expect(detail.balanceCents).toBe(18999);
  });

  it("rejects an overpayment and a duplicate reference", async () => {
    await expect(
      recordPayment(
        { invoiceId: mainInvoice.id, amount: 500, method: "cash" },
        founder,
      ),
    ).rejects.toMatchObject({ code: "PAYMENT_EXCEEDS_BALANCE" });

    await expect(
      recordPayment(
        {
          invoiceId: mainInvoice.id,
          amount: 10,
          method: "bank_transfer",
          reference: "TEST-PARTIAL-1",
        },
        founder,
      ),
    ).rejects.toMatchObject({ code: "DUPLICATE_PAYMENT" });
  });

  it("rejects a replayed idempotency key", async () => {
    await recordPayment(
      {
        invoiceId: mainInvoice.id,
        amount: 10,
        method: "cash",
        idempotencyKey: "idem-integration-1",
      },
      founder,
    );

    await expect(
      recordPayment(
        {
          invoiceId: mainInvoice.id,
          amount: 10,
          method: "cash",
          idempotencyKey: "idem-integration-1",
        },
        founder,
      ),
    ).rejects.toMatchObject({ code: "DUPLICATE_PAYMENT" });
  });

  it("supports multiple payments against one invoice until it is paid", async () => {
    const second = await recordPayment(
      {
        invoiceId: mainInvoice.id,
        amount: 89.99,
        method: "bank_transfer",
        reference: "TEST-PARTIAL-2",
      },
      founder,
    );
    expect(second.status).toBe("partially_paid");

    const third = await recordPayment(
      {
        invoiceId: mainInvoice.id,
        amount: 90,
        method: "cash",
        reference: "TEST-PARTIAL-3",
      },
      founder,
    );
    expect(third.status).toBe("paid");
    expect(third.balance).toBe("0.00");

    const [stored] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, mainInvoice.id))
      .limit(1);
    expect(stored?.status).toBe("paid");

    await expect(
      recordPayment(
        { invoiceId: mainInvoice.id, amount: 1, method: "cash" },
        founder,
      ),
    ).rejects.toMatchObject({ code: "PAYMENT_EXCEEDS_BALANCE" });
  });

  it("refuses payment recording by a client account", async () => {
    await expect(
      recordPayment(
        { invoiceId: mainInvoice.id, amount: 1, method: "cash" },
        { id: clientUser.id, role: "client" },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("only lets a founder reverse a payment, keeping the original row", async () => {
    await expect(
      reversePayment(firstPaymentId, "Wrong reference", {
        id: staff.id,
        role: "staff",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const result = await reversePayment(firstPaymentId, "Duplicate transfer", founder);
    expect(result.status).toBe("partially_paid");

    const [row] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, firstPaymentId))
      .limit(1);
    expect(row?.status).toBe("reversed");
    expect(row?.reversalReason).toBe("Duplicate transfer");
    expect(row?.amount).toBe("100.00");

    const detail = await getInvoiceDetail(mainInvoice.id);
    expect(detail.balanceCents).toBe(10000);
  });

  it("blocks cancelling an invoice with payments, and blocks payments on a cancelled invoice", async () => {
    const voidInvoice = await createInvoice(
      {
        clientId: demoClient.id,
        status: "sent",
        tax: 0,
        currency: "USD",
        dueDate: dueSoon(),
        items: [{ description: "Cancellable work", quantity: 1, unitPrice: 50 }],
      },
      founder,
    );

    const payment = await recordPayment(
      { invoiceId: voidInvoice.id, amount: 20, method: "cash" },
      founder,
    );

    await expect(
      updateInvoice(voidInvoice.id, { status: "void" }, founder),
    ).rejects.toMatchObject({ code: "INVOICE_HAS_PAYMENTS" });

    await reversePayment(payment.payment.id, "Client refunded", founder);
    const cancelled = await updateInvoice(voidInvoice.id, { status: "void" }, founder);
    expect(cancelled.status).toBe("void");

    await expect(
      recordPayment({ invoiceId: voidInvoice.id, amount: 1, method: "cash" }, founder),
    ).rejects.toMatchObject({ code: "INVOICE_VOID" });
  });
});

describe("payment arrangements and discussions", () => {
  let arrangementId: string;
  let bankTransferId: string;

  it("creates an arrangement linked to an invoice and project", async () => {
    const methods = await listPaymentMethods({ activeOnly: true });
    expect(methods.length).toBeGreaterThanOrEqual(2);
    bankTransferId = methods[0]!.id;

    const arrangement = await createArrangement(
      {
        clientId: demoClient.id,
        invoiceId: mainInvoice.id,
        title: "Payment plan for design work",
        paymentTerms: "50% on agreement, 50% on delivery",
        offeredMethodIds: methods.slice(0, 2).map((method) => method.id),
      },
      founder,
    );

    arrangementId = arrangement.id;
    expect(arrangement.status).toBe("draft");
    expect(arrangement.projectId).toBe(demoProject.id);
    expect(Number(arrangement.amount)).toBeGreaterThan(0);
  });

  it("asks the client to choose a method without recording any payment", async () => {
    const methods = await listPaymentMethods({ activeOnly: true });
    const before = await db
      .select({ count: payments.id })
      .from(payments)
      .where(eq(payments.invoiceId, mainInvoice.id));

    const requested = await requestPaymentMethod(
      arrangementId,
      {
        offeredMethodIds: methods.slice(0, 2).map((method) => method.id),
        message: "How would you like to pay this invoice?",
      },
      founder,
    );

    expect(requested?.status).toBe("method_requested");
    expect(requested?.offeredMethods).toHaveLength(2);

    const after = await db
      .select({ count: payments.id })
      .from(payments)
      .where(eq(payments.invoiceId, mainInvoice.id));
    expect(after.length).toBe(before.length);
  });

  it("keeps internal notes out of the client portal", async () => {
    await addArrangementMessage(
      arrangementId,
      { body: "INTERNAL: client usually pays late", visibility: "internal" },
      founder,
    );
    await addArrangementMessage(
      arrangementId,
      { body: "Happy to help with the payment options.", visibility: "client" },
      founder,
    );

    const portalView = await getPortalArrangement(demoClient.id, arrangementId);
    const bodies = portalView.messages.map((message) => message.body);
    expect(bodies).toContain("Happy to help with the payment options.");
    expect(bodies).not.toContain("INTERNAL: client usually pays late");

    const internalView = await getArrangementDetail(arrangementId);
    expect(internalView.messages.map((message) => message.message.body)).toContain(
      "INTERNAL: client usually pays late",
    );
  });

  it("lets the client select an offered method", async () => {
    const updated = await respondToPortalArrangement(
      demoClient.id,
      arrangementId,
      { selectedMethodId: bankTransferId, response: "Bank transfer is easiest." },
      { id: clientUser.id, role: "client", clientId: demoClient.id },
    );

    expect(updated.status).toBe("client_responded");
    expect(updated.selectedMethodId).toBe(bankTransferId);
    expect(updated.selectedMethodLabel).toBeTruthy();
  });

  it("rejects a method that was never offered", async () => {
    const methods = await listPaymentMethods({ activeOnly: true });
    const notOffered = methods.find(
      (method) => method.id !== bankTransferId && method.id !== methods[1]!.id,
    );

    await expect(
      respondToPortalArrangement(
        demoClient.id,
        arrangementId,
        { selectedMethodId: notOffered?.id },
        { id: clientUser.id, role: "client", clientId: demoClient.id },
      ),
    ).rejects.toMatchObject({ code: "METHOD_NOT_OFFERED" });
  });

  it("records agreed terms after the client responds", async () => {
    const agreed = await updateArrangement(
      arrangementId,
      {
        status: "agreed",
        paymentTerms: "Net 14",
        dueDate: dueSoon(),
      },
      founder,
    );

    expect(agreed.status).toBe("agreed");
    expect(agreed.agreedAt).not.toBeNull();
    expect(agreed.paymentTerms).toBe("Net 14");
  });
});

describe("tenant isolation and privacy", () => {
  it("does not expose another tenant's invoice or arrangement", async () => {
    const [arrangement] = await db
      .select()
      .from(billingArrangements)
      .where(eq(billingArrangements.clientId, demoClient.id))
      .limit(1);
    expect(arrangement).toBeTruthy();

    await expect(
      getPortalInvoiceDetail(otherClient.id, mainInvoice.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getPortalArrangement(otherClient.id, arrangement!.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      respondToPortalArrangement(
        otherClient.id,
        arrangement!.id,
        { response: "hijack" },
        { id: clientUser.id, role: "client", clientId: otherClient.id },
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("hides draft billing records from the client until they are requested", async () => {
    const draft = await createArrangement(
      { clientId: demoClient.id, title: "Internal draft payment plan" },
      founder,
    );

    await expect(
      getPortalArrangement(demoClient.id, draft.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      addPortalArrangementMessage(
        demoClient.id,
        draft.id,
        "Can I reply to a draft?",
        { id: clientUser.id, role: "client", clientId: demoClient.id },
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("hides internal invoice and payment notes from the portal payload", async () => {
    const privacyInvoice = await createInvoice(
      {
        clientId: demoClient.id,
        status: "sent",
        tax: 0,
        currency: "USD",
        notes: "PRIVATE INVOICE NOTE",
        items: [{ description: "Private work", quantity: 1, unitPrice: 25 }],
      },
      founder,
    );

    await recordPayment(
      {
        invoiceId: privacyInvoice.id,
        amount: 10,
        method: "cash",
        notes: "PRIVATE PAYMENT NOTE",
        clientDescription: "Thank you for the deposit",
      },
      founder,
    );

    const portal = await getPortalInvoiceDetail(demoClient.id, privacyInvoice.id);
    const serialised = JSON.stringify(portal);

    expect(serialised).not.toContain("PRIVATE INVOICE NOTE");
    expect(serialised).not.toContain("PRIVATE PAYMENT NOTE");
    expect(serialised).toContain("Thank you for the deposit");
    expect("notes" in portal.invoice).toBe(false);
  });
});

describe("persistence and audit trail", () => {
  it("keeps every payment row and writes billing plus security audit events", async () => {
    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, mainInvoice.id));
    // Four payments were recorded; one was reversed but never deleted.
    expect(paymentRows).toHaveLength(4);
    expect(paymentRows.filter((row) => row.status === "reversed")).toHaveLength(1);

    const events = await db
      .select()
      .from(billingEvents)
      .where(eq(billingEvents.invoiceId, mainInvoice.id));
    const actions = events.map((event) => event.action);
    expect(actions).toContain("invoice.created");
    expect(actions).toContain("payment.recorded");
    expect(actions).toContain("payment.reversed");
    expect(actions).toContain("invoice.status_changed");

    const audits = await db.select().from(auditLogs);
    const auditActions = audits.map((entry) => entry.action);
    expect(auditActions).toContain("payment.record");
    expect(auditActions).toContain("payment.reverse");
    expect(auditActions).toContain("billing.payment_method.request");
    expect(auditActions).toContain("portal.billing.respond");

    const methods = await db.select().from(paymentMethods);
    expect(methods.length).toBeGreaterThanOrEqual(3);
  });
});

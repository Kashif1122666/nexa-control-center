import { and, asc, desc, eq, ne } from "drizzle-orm";

import { getDb } from "@/db/client";
import {
  billingArrangements,
  billingEvents,
  billingMessages,
  invoiceItems,
  invoices,
  paymentMethods,
  payments,
  projects,
  users,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import {
  deriveInvoiceStatus,
  remainingBalanceCents,
  sumReceivedCents,
  toCents,
} from "@/lib/finance/money";
import { ApiError } from "@/lib/http";

type ClientActor = Pick<AuthUser, "id" | "role"> & { clientId: string };

/**
 * Every function here receives the client id from the authenticated session,
 * never from the request body, and includes it in every WHERE clause. A client
 * can therefore never read or change another tenant's billing data.
 */

export async function getPortalBillingCenter(clientId: string) {
  const db = await getDb();

  const arrangementRows = await db
    .select({
      arrangement: {
        id: billingArrangements.id,
        title: billingArrangements.title,
        status: billingArrangements.status,
        amount: billingArrangements.amount,
        currency: billingArrangements.currency,
        paymentTerms: billingArrangements.paymentTerms,
        dueDate: billingArrangements.dueDate,
        selectedMethodLabel: billingArrangements.selectedMethodLabel,
        clientResponse: billingArrangements.clientResponse,
        agreedAt: billingArrangements.agreedAt,
        invoiceId: billingArrangements.invoiceId,
        projectId: billingArrangements.projectId,
        createdAt: billingArrangements.createdAt,
        updatedAt: billingArrangements.updatedAt,
      },
      invoiceNumber: invoices.number,
      projectName: projects.name,
    })
    .from(billingArrangements)
    .leftJoin(
      invoices,
      and(
        eq(invoices.id, billingArrangements.invoiceId),
        ne(invoices.status, "draft"),
      ),
    )
    .leftJoin(projects, eq(projects.id, billingArrangements.projectId))
    .where(
      and(
        eq(billingArrangements.clientId, clientId),
        ne(billingArrangements.status, "draft"),
      ),
    )
    .orderBy(desc(billingArrangements.updatedAt));

  const history = await db
    .select({
      id: billingEvents.id,
      action: billingEvents.action,
      note: billingEvents.note,
      createdAt: billingEvents.createdAt,
      invoiceNumber: invoices.number,
      arrangementTitle: billingArrangements.title,
    })
    .from(billingEvents)
    .leftJoin(invoices, eq(invoices.id, billingEvents.invoiceId))
    .leftJoin(
      billingArrangements,
      eq(billingArrangements.id, billingEvents.arrangementId),
    )
    .where(
      and(eq(billingEvents.clientId, clientId), eq(billingEvents.clientVisible, true)),
    )
    .orderBy(desc(billingEvents.createdAt))
    .limit(50);

  const receivedPayments = await db
    .select({
      id: payments.id,
      amount: payments.amount,
      currency: payments.currency,
      method: payments.method,
      reference: payments.reference,
      paidAt: payments.paidAt,
      status: payments.status,
      clientDescription: payments.clientDescription,
      invoiceNumber: invoices.number,
    })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .where(and(eq(invoices.clientId, clientId), ne(invoices.status, "draft")))
    .orderBy(desc(payments.paidAt))
    .limit(50);

  return {
    arrangements: arrangementRows.map(({ arrangement, invoiceNumber, projectName }) => ({
      ...arrangement,
      invoiceNumber,
      projectName,
    })),
    history,
    payments: receivedPayments,
  };
}

export async function getPortalInvoiceDetail(clientId: string, invoiceId: string) {
  const db = await getDb();

  const [invoice] = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      kind: invoices.kind,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      description: invoices.description,
      paymentTerms: invoices.paymentTerms,
      subtotal: invoices.subtotal,
      discount: invoices.discount,
      tax: invoices.tax,
      total: invoices.total,
      currency: invoices.currency,
      projectId: invoices.projectId,
      milestoneId: invoices.milestoneId,
      createdAt: invoices.createdAt,
      updatedAt: invoices.updatedAt,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.id, invoiceId),
        eq(invoices.clientId, clientId),
        ne(invoices.status, "draft"),
      ),
    )
    .limit(1);

  if (!invoice) {
    // 404, not 403: never reveal that another tenant's invoice exists.
    throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found.");
  }

  const [items, paymentRows, arrangementRows, events] = await Promise.all([
    db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, invoice.id))
      .orderBy(asc(invoiceItems.id)),
    db
      .select({
        id: payments.id,
        amount: payments.amount,
        currency: payments.currency,
        method: payments.method,
        reference: payments.reference,
        paidAt: payments.paidAt,
        status: payments.status,
        clientDescription: payments.clientDescription,
      })
      .from(payments)
      .where(eq(payments.invoiceId, invoice.id))
      .orderBy(desc(payments.paidAt)),
    db
      .select({
        id: billingArrangements.id,
        title: billingArrangements.title,
        status: billingArrangements.status,
        selectedMethodLabel: billingArrangements.selectedMethodLabel,
        paymentTerms: billingArrangements.paymentTerms,
        dueDate: billingArrangements.dueDate,
      })
      .from(billingArrangements)
      .where(
        and(
          eq(billingArrangements.invoiceId, invoice.id),
          eq(billingArrangements.clientId, clientId),
          ne(billingArrangements.status, "draft"),
        ),
      )
      .orderBy(desc(billingArrangements.createdAt)),
    db
      .select({
        id: billingEvents.id,
        action: billingEvents.action,
        note: billingEvents.note,
        createdAt: billingEvents.createdAt,
      })
      .from(billingEvents)
      .where(
        and(
          eq(billingEvents.invoiceId, invoice.id),
          eq(billingEvents.clientId, clientId),
          eq(billingEvents.clientVisible, true),
        ),
      )
      .orderBy(desc(billingEvents.createdAt))
      .limit(50),
  ]);

  const paidCents = sumReceivedCents(paymentRows);
  const totalCents = toCents(invoice.total);

  return {
    invoice,
    items,
    payments: paymentRows,
    arrangements: arrangementRows,
    history: events,
    paidCents,
    totalCents,
    balanceCents: remainingBalanceCents(totalCents, paidCents),
    derivedStatus: deriveInvoiceStatus({
      currentStatus: invoice.status,
      totalCents,
      paidCents,
      dueDate: invoice.dueDate,
    }),
  };
}

export async function getPortalArrangement(clientId: string, arrangementId: string) {
  const db = await getDb();

  const [arrangement] = await db
    .select({
      id: billingArrangements.id,
      title: billingArrangements.title,
      status: billingArrangements.status,
      amount: billingArrangements.amount,
      currency: billingArrangements.currency,
      paymentTerms: billingArrangements.paymentTerms,
      dueDate: billingArrangements.dueDate,
      offeredMethods: billingArrangements.offeredMethods,
      selectedMethodId: billingArrangements.selectedMethodId,
      selectedMethodLabel: billingArrangements.selectedMethodLabel,
      clientResponse: billingArrangements.clientResponse,
      agreedAt: billingArrangements.agreedAt,
      invoiceId: billingArrangements.invoiceId,
      projectId: billingArrangements.projectId,
      createdAt: billingArrangements.createdAt,
      updatedAt: billingArrangements.updatedAt,
    })
    .from(billingArrangements)
    .where(
      and(
        eq(billingArrangements.id, arrangementId),
        eq(billingArrangements.clientId, clientId),
        ne(billingArrangements.status, "draft"),
      ),
    )
    .limit(1);

  if (!arrangement) {
    throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
  }

  const [messages, events, invoice] = await Promise.all([
    db
      .select({
        id: billingMessages.id,
        authorRole: billingMessages.authorRole,
        body: billingMessages.body,
        createdAt: billingMessages.createdAt,
        authorName: users.name,
      })
      .from(billingMessages)
      .leftJoin(users, eq(users.id, billingMessages.authorId))
      .where(
        and(
          eq(billingMessages.arrangementId, arrangement.id),
          eq(billingMessages.visibility, "client"),
        ),
      )
      .orderBy(asc(billingMessages.createdAt)),
    db
      .select({
        id: billingEvents.id,
        action: billingEvents.action,
        note: billingEvents.note,
        createdAt: billingEvents.createdAt,
      })
      .from(billingEvents)
      .where(
        and(
          eq(billingEvents.arrangementId, arrangement.id),
          eq(billingEvents.clientId, clientId),
          eq(billingEvents.clientVisible, true),
        ),
      )
      .orderBy(desc(billingEvents.createdAt))
      .limit(50),
    arrangement.invoiceId
      ? db
          .select({
            id: invoices.id,
            number: invoices.number,
            total: invoices.total,
            currency: invoices.currency,
            dueDate: invoices.dueDate,
            status: invoices.status,
          })
          .from(invoices)
          .where(
            and(
              eq(invoices.id, arrangement.invoiceId),
              eq(invoices.clientId, clientId),
              ne(invoices.status, "draft"),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    arrangement,
    messages,
    history: events,
    invoice: invoice[0] ?? null,
  };
}

export async function respondToPortalArrangement(
  clientId: string,
  arrangementId: string,
  input: {
    selectedMethodId?: string | null;
    customMethod?: string | null;
    response?: string | null;
  },
  actor: ClientActor,
) {
  const db = await getDb();

  const result = await db.transaction(async (tx) => {
    const [arrangement] = await tx
      .select()
      .from(billingArrangements)
      .where(
        and(
          eq(billingArrangements.id, arrangementId),
          eq(billingArrangements.clientId, clientId),
        ),
      )
      .limit(1)
      .for("update");

    if (!arrangement) {
      throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
    }
    if (!["method_requested", "client_responded"].includes(arrangement.status)) {
      throw new ApiError(
        409,
        "ARRANGEMENT_NOT_OPEN",
        "This payment request is no longer open for changes.",
      );
    }

    const offered = arrangement.offeredMethods;
    let nextMethodId = arrangement.selectedMethodId;
    let nextLabel = arrangement.selectedMethodLabel;

    if (input.selectedMethodId) {
      const match = offered.find((method) => method.id === input.selectedMethodId);
      if (!match) {
        throw new ApiError(
          422,
          "METHOD_NOT_OFFERED",
          "That payment method was not offered for this request.",
        );
      }
      const [existingMethod] = await tx
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(eq(paymentMethods.id, match.id))
        .limit(1);
      if (!existingMethod) {
        throw new ApiError(
          422,
          "METHOD_UNAVAILABLE",
          "That payment method is no longer available. Ask the team for another option.",
        );
      }
      nextMethodId = match.id;
      nextLabel = match.name;
    } else if (input.customMethod?.trim()) {
      // Asking for another option supersedes a previous selection.
      nextMethodId = null;
      nextLabel = `Requested: ${input.customMethod.trim()}`;
    }

    const [updated] = await tx
      .update(billingArrangements)
      .set({
        selectedMethodId: nextMethodId,
        selectedMethodLabel: nextLabel,
        clientResponse: input.response?.trim() || arrangement.clientResponse,
        status: "client_responded",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(billingArrangements.id, arrangement.id),
          eq(billingArrangements.clientId, clientId),
        ),
      )
      .returning();

    if (!updated) {
      throw new ApiError(500, "UPDATE_FAILED", "Could not save your response.");
    }

    const summary = [
      input.selectedMethodId && nextLabel ? `Client selected ${nextLabel}.` : null,
      !input.selectedMethodId && input.customMethod?.trim()
        ? `Client requested another method: ${input.customMethod.trim()}.`
        : null,
      input.response?.trim() ? `Client note: ${input.response.trim()}` : null,
    ]
      .filter(Boolean)
      .join(" ");

    await tx.insert(billingMessages).values({
      arrangementId: arrangement.id,
      authorId: actor.id,
      authorRole: "client",
      visibility: "client",
      body: summary || "Client responded to the payment request.",
    });

    await tx.insert(billingEvents).values({
      clientId,
      projectId: arrangement.projectId,
      invoiceId: arrangement.invoiceId,
      arrangementId: arrangement.id,
      action: "payment_method.selected_by_client",
      actorId: actor.id,
      actorRole: actor.role,
      previousValues: {
        status: arrangement.status,
        selectedMethodLabel: arrangement.selectedMethodLabel,
      },
      newValues: { status: "client_responded", selectedMethodLabel: nextLabel },
      clientVisible: true,
    });

    return updated;
  });

  await recordAudit({
    actor,
    action: "portal.billing.respond",
    entityType: "billing_arrangement",
    entityId: arrangementId,
    metadata: { clientId, selectedMethodId: input.selectedMethodId ?? null },
  });

  return result;
}

export async function addPortalArrangementMessage(
  clientId: string,
  arrangementId: string,
  body: string,
  actor: ClientActor,
) {
  const db = await getDb();

  const [arrangement] = await db
    .select({ id: billingArrangements.id, status: billingArrangements.status })
    .from(billingArrangements)
    .where(
      and(
        eq(billingArrangements.id, arrangementId),
        eq(billingArrangements.clientId, clientId),
        ne(billingArrangements.status, "draft"),
      ),
    )
    .limit(1);

  if (!arrangement) {
    throw new ApiError(404, "ARRANGEMENT_NOT_FOUND", "Billing record not found.");
  }
  if (arrangement.status === "cancelled" || arrangement.status === "closed") {
    throw new ApiError(409, "ARRANGEMENT_FINAL", "This billing discussion is closed.");
  }

  const [message] = await db
    .insert(billingMessages)
    .values({
      arrangementId,
      authorId: actor.id,
      authorRole: "client",
      visibility: "client",
      body: body.trim(),
    })
    .returning();

  await recordAudit({
    actor,
    action: "portal.billing.message",
    entityType: "billing_arrangement",
    entityId: arrangementId,
    metadata: { clientId },
  });

  return message;
}

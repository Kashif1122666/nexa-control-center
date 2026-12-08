import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import {
  approvals,
  clients,
  conversations,
  deliverables,
  invoices,
  messages,
  milestones,
  payments,
  projectUpdates,
  projects,
  supportTickets,
  webArtifacts,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import {
  deriveInvoiceStatus,
  remainingBalanceCents,
  toCents,
} from "@/lib/finance/money";
import { ApiError } from "@/lib/http";
import { notifyFounders } from "@/lib/notifications";
import { computeProjectProgress, nextMilestone } from "@/lib/projects/progress";
import type { TicketStatus } from "@/types/domain";

type ClientActor = Pick<AuthUser, "id" | "role"> & { clientId: string };

async function assertProjectOwnership(clientId: string, projectId: string) {
  const db = await getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.clientId, clientId)))
    .limit(1);

  if (!project) {
    throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }
  return project;
}

export async function getPortalOverview(clientId: string) {
  const db = await getDb();

  const [client] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!client) throw new ApiError(404, "CLIENT_NOT_FOUND", "Client not found.");

  const projectRows = await db
    .select()
    .from(projects)
    .where(eq(projects.clientId, clientId))
    .orderBy(desc(projects.updatedAt));

  const milestoneRows = await db
    .select({
      projectId: milestones.projectId,
      status: milestones.status,
      title: milestones.title,
      position: milestones.position,
      id: milestones.id,
    })
    .from(milestones)
    .where(
      and(
        eq(milestones.clientVisible, true),
        inArray(
          milestones.projectId,
          projectRows.length > 0
            ? projectRows.map((project) => project.id)
            : ["00000000-0000-0000-0000-000000000000"],
        ),
      ),
    );

  const progressByProject = new Map<string, number>();
  for (const project of projectRows) {
    progressByProject.set(
      project.id,
      computeProjectProgress(
        milestoneRows.filter((milestone) => milestone.projectId === project.id),
      ),
    );
  }

  const invoiceRows = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      total: invoices.total,
      currency: invoices.currency,
      dueDate: invoices.dueDate,
    })
    .from(invoices)
    .where(and(eq(invoices.clientId, clientId), ne(invoices.status, "draft")))
    .orderBy(desc(invoices.createdAt));

  const paidRows = await db
    .select({
      invoiceId: payments.invoiceId,
      paid: sql<string>`sum(${payments.amount})::text`,
    })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .where(eq(invoices.clientId, clientId))
    .groupBy(payments.invoiceId);

  const paidByInvoice = new Map(paidRows.map((row) => [row.invoiceId, row.paid]));

  const outstanding = invoiceRows
    .filter((invoice) => !["paid", "void", "draft"].includes(invoice.status))
    .reduce(
      (sum, invoice) =>
        sum + Math.max(0, Number(invoice.total) - Number(paidByInvoice.get(invoice.id) ?? 0)),
      0,
    );

  const updates = await db
    .select({
      update: projectUpdates,
      projectName: projects.name,
    })
    .from(projectUpdates)
    .innerJoin(projects, eq(projects.id, projectUpdates.projectId))
    .where(and(eq(projects.clientId, clientId), eq(projectUpdates.clientVisible, true)))
    .orderBy(desc(projectUpdates.createdAt))
    .limit(6);

  const openTickets = await db
    .select({ id: supportTickets.id })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.clientId, clientId),
        inArray(supportTickets.status, ["open", "in_progress"]),
      ),
    );

  return {
    client,
    projects: projectRows.map((project) => ({
      project,
      progress: progressByProject.get(project.id) ?? 0,
      nextMilestone: nextMilestone(
        milestoneRows.filter((milestone) => milestone.projectId === project.id),
      ),
    })),
    invoices: invoiceRows.map((invoice) => ({
      invoice,
      paid: paidByInvoice.get(invoice.id) ?? "0",
    })),
    outstanding: outstanding.toFixed(2),
    updates,
    openTickets: openTickets.length,
  };
}

export async function getPortalProject(clientId: string, projectId: string) {
  const db = await getDb();
  const project = await assertProjectOwnership(clientId, projectId);

  const milestoneRows = await db
    .select()
    .from(milestones)
    .where(and(eq(milestones.projectId, projectId), eq(milestones.clientVisible, true)))
    .orderBy(milestones.position);

  const deliverableRows = await db
    .select()
    .from(deliverables)
    .where(and(eq(deliverables.projectId, projectId), eq(deliverables.clientVisible, true)))
    .orderBy(desc(deliverables.createdAt));

  const updateRows = await db
    .select()
    .from(projectUpdates)
    .where(and(eq(projectUpdates.projectId, projectId), eq(projectUpdates.clientVisible, true)))
    .orderBy(desc(projectUpdates.createdAt));

  // Only published artifacts belonging to this client's project are exposed.
  const artifactRows = await db
    .select({
      id: webArtifacts.id,
      title: webArtifacts.title,
      slug: webArtifacts.slug,
      kind: webArtifacts.kind,
      updatedAt: webArtifacts.updatedAt,
    })
    .from(webArtifacts)
    .where(
      and(
        eq(webArtifacts.projectId, projectId),
        eq(webArtifacts.clientId, clientId),
        eq(webArtifacts.status, "published"),
      ),
    )
    .orderBy(desc(webArtifacts.updatedAt));

  return {
    project,
    milestones: milestoneRows,
    deliverables: deliverableRows,
    updates: updateRows,
    artifacts: artifactRows,
    progress: computeProjectProgress(milestoneRows),
  };
}

/**
 * A client may approve or request a revision on a milestone that belongs to
 * their own project. The decision is recorded both as an approval row and as a
 * client-visible project update, and the founders are notified.
 */
export async function decideMilestoneAsClient(input: {
  clientId: string;
  milestoneId: string;
  decision: "approve" | "request_revision";
  note?: string | null;
  actor: ClientActor;
}) {
  const db = await getDb();

  const [row] = await db
    .select({ milestone: milestones, project: projects })
    .from(milestones)
    .innerJoin(projects, eq(projects.id, milestones.projectId))
    .where(
      and(
        eq(milestones.id, input.milestoneId),
        eq(projects.clientId, input.clientId),
        eq(milestones.clientVisible, true),
      ),
    )
    .limit(1);

  if (!row) {
    throw new ApiError(404, "MILESTONE_NOT_FOUND", "Milestone not found.");
  }

  const approved = input.decision === "approve";

  const [updated] = await db
    .update(milestones)
    .set({
      status: approved ? "approved" : "in_progress",
      completedAt: approved ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(milestones.id, input.milestoneId))
    .returning();

  await db.insert(approvals).values({
    projectId: row.project.id,
    milestoneId: row.milestone.id,
    type: "milestone",
    title: `${approved ? "Approved" : "Revision requested"}: ${row.milestone.title}`,
    description: input.note ?? null,
    status: approved ? "approved" : "rejected",
    decidedById: input.actor.id,
    decisionNote: input.note ?? null,
    decidedAt: new Date(),
  });

  await db.insert(projectUpdates).values({
    projectId: row.project.id,
    title: approved ? "Milestone approved by client" : "Client requested a revision",
    body: approved
      ? `The client approved "${row.milestone.title}".`
      : `The client requested a revision on "${row.milestone.title}".${
          input.note ? ` Note: ${input.note}` : ""
        }`,
    clientVisible: true,
    createdById: input.actor.id,
  });

  if (approved && row.project.status === "awaiting_client") {
    await db
      .update(projects)
      .set({ status: "in_progress", updatedAt: new Date() })
      .where(eq(projects.id, row.project.id));
  }
  if (!approved && row.project.status !== "awaiting_client") {
    await db
      .update(projects)
      .set({ status: "awaiting_client", updatedAt: new Date() })
      .where(eq(projects.id, row.project.id));
  }

  await notifyFounders({
    title: approved ? "Client approved a milestone" : "Client requested a revision",
    body: `${row.project.name} · ${row.milestone.title}`,
    href: `/projects/${row.project.id}`,
  });

  await recordAudit({
    actor: input.actor,
    action: approved ? "portal.milestone.approved" : "portal.milestone.revision_requested",
    entityType: "milestone",
    entityId: row.milestone.id,
    metadata: { projectId: row.project.id, clientId: input.clientId },
  });

  return updated;
}

export async function getPortalInvoices(clientId: string) {
  const db = await getDb();
  const rows = await db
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
      createdAt: invoices.createdAt,
      updatedAt: invoices.updatedAt,
    })
    .from(invoices)
    .where(and(eq(invoices.clientId, clientId), ne(invoices.status, "draft")))
    .orderBy(desc(invoices.createdAt));

  const paidRows = await db
    .select({
      invoiceId: payments.invoiceId,
      paid: sql<string>`sum(${payments.amount})::text`,
    })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .where(eq(invoices.clientId, clientId))
    .groupBy(payments.invoiceId);

  const paidByInvoice = new Map(paidRows.map((row) => [row.invoiceId, row.paid]));

  return rows.map((invoice) => {
    const paid = paidByInvoice.get(invoice.id) ?? "0";
    const paidCents = toCents(paid);
    const totalCents = toCents(invoice.total);

    return {
      invoice,
      paid,
      balance: (remainingBalanceCents(totalCents, paidCents) / 100).toFixed(2),
      derivedStatus: deriveInvoiceStatus({
        currentStatus: invoice.status,
        totalCents,
        paidCents,
        dueDate: invoice.dueDate,
      }),
    };
  });
}

export async function createPortalTicket(
  clientId: string,
  input: { subject: string; description: string; priority: "low" | "medium" | "high" | "urgent" },
  actor: ClientActor,
) {
  const db = await getDb();
  const [created] = await db
    .insert(supportTickets)
    .values({
      clientId,
      subject: input.subject,
      description: input.description,
      priority: input.priority,
      status: "open",
      createdById: actor.id,
    })
    .returning();

  if (!created) throw new ApiError(500, "CREATE_FAILED", "Could not create the ticket.");

  await notifyFounders({
    title: "New support ticket",
    body: `${input.subject} (${input.priority})`,
    href: "/support",
  });

  await recordAudit({
    actor,
    action: "portal.ticket.create",
    entityType: "support_ticket",
    entityId: created.id,
    metadata: { clientId, priority: input.priority },
  });

  return created;
}

export async function getPortalTickets(clientId: string) {
  const db = await getDb();
  return db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.clientId, clientId))
    .orderBy(desc(supportTickets.createdAt));
}

export async function getPortalConversations(clientId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(conversations)
    .where(eq(conversations.clientId, clientId))
    .orderBy(desc(conversations.updatedAt));

  const lastMessages = await db
    .select({
      conversationId: messages.conversationId,
      body: messages.body,
      createdAt: messages.createdAt,
      senderRole: messages.senderRole,
    })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(eq(conversations.clientId, clientId))
    .orderBy(desc(messages.createdAt));

  const lastByConversation = new Map<string, (typeof lastMessages)[number]>();
  for (const message of lastMessages) {
    if (!lastByConversation.has(message.conversationId)) {
      lastByConversation.set(message.conversationId, message);
    }
  }

  return rows.map((conversation) => ({
    conversation,
    lastMessage: lastByConversation.get(conversation.id) ?? null,
  }));
}

export async function createPortalConversation(
  clientId: string,
  input: { subject: string; projectId?: string | null; body: string },
  actor: ClientActor,
) {
  const db = await getDb();

  if (input.projectId) {
    await assertProjectOwnership(clientId, input.projectId);
  }

  const [conversation] = await db
    .insert(conversations)
    .values({
      clientId,
      projectId: input.projectId ?? null,
      subject: input.subject,
      status: "open",
    })
    .returning();

  if (!conversation) throw new ApiError(500, "CREATE_FAILED", "Could not start the conversation.");

  await db.insert(messages).values({
    conversationId: conversation.id,
    senderRole: "client",
    senderId: actor.id,
    body: input.body,
  });

  await notifyFounders({
    title: "New client message",
    body: input.subject,
    href: "/settings",
  });

  await recordAudit({
    actor,
    action: "portal.conversation.create",
    entityType: "conversation",
    entityId: conversation.id,
    metadata: { clientId, projectId: input.projectId ?? null },
  });

  return conversation;
}

export async function getPortalConversation(clientId: string, conversationId: string) {
  const db = await getDb();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.clientId, clientId)))
    .limit(1);

  if (!conversation) {
    throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
  }

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.createdAt);

  return { conversation, messages: rows };
}

export async function addPortalMessage(
  clientId: string,
  conversationId: string,
  body: string,
  actor: ClientActor,
) {
  const db = await getDb();
  const { conversation } = await getPortalConversation(clientId, conversationId);

  const [created] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      senderRole: "client",
      senderId: actor.id,
      body,
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversation.id));

  await recordAudit({
    actor,
    action: "portal.message.create",
    entityType: "conversation",
    entityId: conversation.id,
    metadata: { clientId },
  });

  return created;
}

export async function updateTicketStatusAsInternal(
  ticketId: string,
  status: TicketStatus,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [updated] = await db
    .update(supportTickets)
    .set({ status, updatedAt: new Date() })
    .where(eq(supportTickets.id, ticketId))
    .returning();

  if (!updated) throw new ApiError(404, "TICKET_NOT_FOUND", "Ticket not found.");

  await recordAudit({
    actor,
    action: "ticket.status",
    entityType: "support_ticket",
    entityId: ticketId,
    metadata: { status },
  });

  return updated;
}

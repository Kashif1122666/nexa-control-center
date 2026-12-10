import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { clients, leads, proposals } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import { createProject } from "@/lib/projects/service";
import type { ProposalStatus } from "@/types/domain";

export async function createProposal(
  input: {
    leadId?: string | null;
    clientId?: string | null;
    title: string;
    scope: string;
    deliverables?: string[];
    price: number;
    currency: string;
    timeline?: string | null;
    status: ProposalStatus;
    validUntil?: string | null;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [created] = await db
    .insert(proposals)
    .values({
      leadId: input.leadId ?? null,
      clientId: input.clientId ?? null,
      title: input.title,
      scope: input.scope,
      deliverables: input.deliverables ?? [],
      price: input.price.toFixed(2),
      currency: input.currency.toUpperCase(),
      timeline: input.timeline ?? null,
      status: input.status,
      validUntil: input.validUntil ? new Date(input.validUntil) : null,
      createdById: actor.id,
    })
    .returning();

  if (!created) throw new ApiError(500, "CREATE_FAILED", "Could not create the proposal.");

  await recordAudit({
    actor,
    action: "proposal.create",
    entityType: "proposal",
    entityId: created.id,
    metadata: { title: created.title, price: created.price },
  });

  return created;
}

export async function updateProposalStatus(
  id: string,
  status: ProposalStatus,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [updated] = await db
    .update(proposals)
    .set({ status, updatedAt: new Date() })
    .where(eq(proposals.id, id))
    .returning();

  if (!updated) throw new ApiError(404, "PROPOSAL_NOT_FOUND", "Proposal not found.");

  await recordAudit({
    actor,
    action: "proposal.status",
    entityType: "proposal",
    entityId: id,
    metadata: { status },
  });

  return updated;
}

/**
 * Accept a proposal and create the project record from it. This is a deliberate
 * human action; the AI agents can draft proposals but cannot accept them.
 */
export async function acceptProposalAndCreateProject(
  id: string,
  input: { serviceType?: string },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id)).limit(1);
  if (!proposal) throw new ApiError(404, "PROPOSAL_NOT_FOUND", "Proposal not found.");
  if (proposal.status === "accepted") {
    throw new ApiError(409, "ALREADY_ACCEPTED", "This proposal has already been accepted.");
  }

  let clientId = proposal.clientId;

  if (!clientId && proposal.leadId) {
    const [lead] = await db
      .select()
      .from(leads)
      .where(eq(leads.id, proposal.leadId))
      .limit(1);
    if (lead) {
      const [client] = await db
        .insert(clients)
        .values({
          name: lead.companyName,
          contactName: lead.contactName,
          email: lead.email,
          phone: lead.phone,
          industry: lead.industry,
          website: lead.website,
          status: "active",
          notes: `Created from accepted proposal "${proposal.title}".`,
        })
        .returning();
      clientId = client?.id ?? null;
    }
  }

  if (!clientId) {
    throw new ApiError(
      422,
      "NO_CLIENT",
      "Attach a client or lead to the proposal before accepting it.",
    );
  }

  const project = await createProject(
    {
      clientId,
      name: proposal.title,
      serviceType: input.serviceType?.trim() || "Custom Software",
      description: proposal.scope,
      requirements: (proposal.deliverables ?? []).join("\n"),
      status: "planning",
      paymentStatus: "unpaid",
      startDate: null,
      dueDate: null,
      budget: Number(proposal.price),
      agentIds: [],
    },
    actor,
  );

  const [updated] = await db
    .update(proposals)
    .set({ status: "accepted", clientId, updatedAt: new Date() })
    .where(eq(proposals.id, id))
    .returning();

  await recordAudit({
    actor,
    action: "proposal.accept",
    entityType: "proposal",
    entityId: id,
    metadata: { projectId: project.id, clientId },
  });

  return { proposal: updated, project };
}

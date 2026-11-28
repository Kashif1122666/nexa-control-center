import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { clients, leadActivities, leads } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import type { LeadCreateInput } from "@/lib/validation";
import type { LeadStatus } from "@/types/domain";

export async function createLead(
  input: LeadCreateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [created] = await db
    .insert(leads)
    .values({
      companyName: input.companyName,
      contactName: input.contactName ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      industry: input.industry ?? null,
      website: input.website ?? null,
      source: input.source ?? null,
      status: input.status,
      notes: input.notes ?? null,
      estimatedValue:
        input.estimatedValue === null || input.estimatedValue === undefined
          ? null
          : input.estimatedValue.toFixed(2),
      assignedAgentId: input.assignedAgentId ?? null,
      followUpAt: input.followUpAt ? new Date(input.followUpAt) : null,
      createdById: actor.id,
    })
    .returning();

  if (!created) throw new ApiError(500, "CREATE_FAILED", "Could not create the lead.");

  await db.insert(leadActivities).values({
    leadId: created.id,
    type: "created",
    note: "Lead created.",
    actorId: actor.id,
  });

  await recordAudit({
    actor,
    action: "lead.create",
    entityType: "lead",
    entityId: created.id,
    metadata: { companyName: created.companyName },
  });

  return created;
}

export async function updateLead(
  id: string,
  input: Partial<LeadCreateInput> & { status?: LeadStatus },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(leads).where(eq(leads.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found.");

  const patch: Partial<typeof leads.$inferInsert> = { updatedAt: new Date() };
  for (const key of [
    "companyName",
    "contactName",
    "email",
    "phone",
    "industry",
    "website",
    "source",
    "status",
    "notes",
    "assignedAgentId",
  ] as const) {
    if (input[key] !== undefined) {
      (patch as Record<string, unknown>)[key] = input[key];
    }
  }
  if (input.estimatedValue !== undefined) {
    patch.estimatedValue =
      input.estimatedValue === null ? null : input.estimatedValue.toFixed(2);
  }
  if (input.followUpAt !== undefined) {
    patch.followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
  }

  const [updated] = await db.update(leads).set(patch).where(eq(leads.id, id)).returning();

  if (input.status && input.status !== existing.status) {
    await db.insert(leadActivities).values({
      leadId: id,
      type: "status_changed",
      note: `Status changed from ${existing.status} to ${input.status}.`,
      actorId: actor.id,
    });
  }

  await recordAudit({
    actor,
    action: "lead.update",
    entityType: "lead",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

export async function addLeadActivity(
  leadId: string,
  input: { type: string; note: string },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [lead] = await db.select({ id: leads.id }).from(leads).where(eq(leads.id, leadId)).limit(1);
  if (!lead) throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found.");

  const [created] = await db
    .insert(leadActivities)
    .values({ leadId, type: input.type, note: input.note, actorId: actor.id })
    .returning();

  await recordAudit({
    actor,
    action: "lead.activity",
    entityType: "lead",
    entityId: leadId,
    metadata: { type: input.type },
  });

  return created;
}

export async function convertLeadToClient(
  leadId: string,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
  if (!lead) throw new ApiError(404, "LEAD_NOT_FOUND", "Lead not found.");
  if (lead.status === "lost") {
    throw new ApiError(409, "LEAD_LOST", "A lost lead cannot be converted.");
  }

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
      notes: `Converted from lead on ${new Date().toISOString().slice(0, 10)}.`,
    })
    .returning();

  if (!client) throw new ApiError(500, "CONVERT_FAILED", "Could not create the client.");

  await db
    .update(leads)
    .set({ status: "won", updatedAt: new Date() })
    .where(eq(leads.id, leadId));

  await db.insert(leadActivities).values({
    leadId,
    type: "converted",
    note: `Converted to client "${client.name}".`,
    actorId: actor.id,
  });

  await recordAudit({
    actor,
    action: "lead.convert",
    entityType: "lead",
    entityId: leadId,
    metadata: { clientId: client.id },
  });

  return client;
}

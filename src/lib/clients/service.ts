import { eq, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import { clients, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import type { ClientCreateInput } from "@/lib/validation";

export async function createClient(
  input: ClientCreateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();

  if (input.portalEmail) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.portalEmail.toLowerCase()}`)
      .limit(1);
    if (existing) {
      throw new ApiError(409, "EMAIL_IN_USE", "A user with that portal email already exists.");
    }
    if (!input.portalPassword) {
      throw new ApiError(
        422,
        "PORTAL_PASSWORD_REQUIRED",
        "Set a portal password when creating a client login.",
      );
    }
  }

  const [client] = await db
    .insert(clients)
    .values({
      name: input.name,
      contactName: input.contactName ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      industry: input.industry ?? null,
      website: input.website ?? null,
      status: input.status,
      notes: input.notes ?? null,
    })
    .returning();

  if (!client) throw new ApiError(500, "CREATE_FAILED", "Could not create the client.");

  if (input.portalEmail && input.portalPassword) {
    await db.insert(users).values({
      email: input.portalEmail.toLowerCase(),
      name: input.contactName ?? input.name,
      passwordHash: await hashPassword(input.portalPassword),
      role: "client",
      clientId: client.id,
    });
  }

  await recordAudit({
    actor,
    action: "client.create",
    entityType: "client",
    entityId: client.id,
    metadata: { name: client.name, portalAccess: Boolean(input.portalEmail) },
  });

  return client;
}

export async function updateClient(
  id: string,
  input: Partial<ClientCreateInput>,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "CLIENT_NOT_FOUND", "Client not found.");

  const patch: Partial<typeof clients.$inferInsert> = { updatedAt: new Date() };
  for (const key of ["name", "contactName", "email", "phone", "industry", "website", "status", "notes"] as const) {
    if (input[key] !== undefined) {
      (patch as Record<string, unknown>)[key] = input[key];
    }
  }

  const [updated] = await db
    .update(clients)
    .set(patch)
    .where(eq(clients.id, id))
    .returning();

  await recordAudit({
    actor,
    action: "client.update",
    entityType: "client",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

import { getDb } from "@/db/client";
import { auditLogs } from "@/db/schema";
import type { AuthUser } from "@/lib/auth/session";

export type AuditInput = {
  actor?: Pick<AuthUser, "id" | "role"> | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

/**
 * Audit logging must never break the user's request. Failures are reported to the
 * server log but not surfaced to the caller.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(auditLogs).values({
      actorId: input.actor?.id ?? null,
      actorRole: input.actor?.role ?? "system",
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata ?? null,
      ip: input.ip ?? null,
    });
  } catch (error) {
    console.error("[audit] failed to record audit log", error);
  }
}

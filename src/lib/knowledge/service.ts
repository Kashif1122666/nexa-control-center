import { and, desc, eq, ilike, or, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import { agents, knowledgeDocuments } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import type { KnowledgeScope } from "@/types/domain";

export type KnowledgeInput = {
  title: string;
  category: string;
  scope: KnowledgeScope;
  department?: string | null;
  agentId?: string | null;
  clientId?: string | null;
  projectId?: string | null;
  content: string;
  tags?: string[];
};

export async function createKnowledgeDocument(
  input: KnowledgeInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();

  if (input.agentId) {
    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, input.agentId))
      .limit(1);
    if (!agent) throw new ApiError(422, "AGENT_NOT_FOUND", "Agent not found.");
  }

  const [created] = await db
    .insert(knowledgeDocuments)
    .values({
      title: input.title,
      category: input.category,
      scope: input.scope,
      department: input.department ?? null,
      agentId: input.agentId ?? null,
      clientId: input.clientId ?? null,
      projectId: input.projectId ?? null,
      content: input.content,
      tags: input.tags ?? [],
      createdById: actor.id,
    })
    .returning();

  if (!created) throw new ApiError(500, "CREATE_FAILED", "Could not save the document.");

  await recordAudit({
    actor,
    action: "knowledge.create",
    entityType: "knowledge_document",
    entityId: created.id,
    metadata: { title: created.title, scope: created.scope },
  });

  return created;
}

export async function updateKnowledgeDocument(
  id: string,
  input: Partial<KnowledgeInput>,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(knowledgeDocuments)
    .where(eq(knowledgeDocuments.id, id))
    .limit(1);
  if (!existing) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document not found.");

  const patch: Partial<typeof knowledgeDocuments.$inferInsert> = {
    updatedAt: new Date(),
  };
  for (const key of [
    "title",
    "category",
    "scope",
    "department",
    "agentId",
    "clientId",
    "projectId",
    "content",
    "tags",
  ] as const) {
    if (input[key] !== undefined) {
      (patch as Record<string, unknown>)[key] = input[key];
    }
  }

  const [updated] = await db
    .update(knowledgeDocuments)
    .set(patch)
    .where(eq(knowledgeDocuments.id, id))
    .returning();

  await recordAudit({
    actor,
    action: "knowledge.update",
    entityType: "knowledge_document",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

export async function deleteKnowledgeDocument(
  id: string,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [deleted] = await db
    .delete(knowledgeDocuments)
    .where(eq(knowledgeDocuments.id, id))
    .returning({ id: knowledgeDocuments.id, title: knowledgeDocuments.title });

  if (!deleted) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Document not found.");

  await recordAudit({
    actor,
    action: "knowledge.delete",
    entityType: "knowledge_document",
    entityId: id,
    metadata: { title: deleted.title },
  });

  return deleted;
}

/**
 * Search authorised knowledge. This is used by the knowledge page and mirrors the
 * scoping rules the execution service applies when building agent context.
 */
export async function searchKnowledge(input: {
  query?: string;
  scope?: KnowledgeScope | "all";
  limit?: number;
}) {
  const db = await getDb();
  const conditions = [];

  if (input.scope && input.scope !== "all") {
    conditions.push(eq(knowledgeDocuments.scope, input.scope));
  }
  if (input.query?.trim()) {
    const term = `%${input.query.trim()}%`;
    conditions.push(
      or(
        ilike(knowledgeDocuments.title, term),
        ilike(knowledgeDocuments.content, term),
        ilike(knowledgeDocuments.category, term),
        sql`${knowledgeDocuments.tags}::text ilike ${term}`,
      ),
    );
  }

  return db
    .select()
    .from(knowledgeDocuments)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(knowledgeDocuments.updatedAt))
    .limit(Math.min(input.limit ?? 100, 200));
}

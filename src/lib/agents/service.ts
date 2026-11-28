import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { agents } from "@/db/schema";
import { getProvider } from "@/lib/ai/registry";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import { slugify } from "@/lib/format";
import type { AgentUpdateInput } from "@/lib/validation";
import type { AgentCategory, AgentStatus } from "@/types/domain";

export type AgentCreateInput = AgentUpdateInput & {
  id?: string;
  name: string;
  department: string;
  category: AgentCategory;
  role: string;
  description: string;
};

export async function getAgent(id: string) {
  const db = await getDb();
  const [agent] = await db.select().from(agents).where(eq(agents.id, id)).limit(1);
  return agent ?? null;
}

export async function createAgent(
  input: AgentCreateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const id = input.id ?? slugify(input.name);

  if (!id) {
    throw new ApiError(422, "INVALID_AGENT_ID", "The agent name must contain letters or numbers.");
  }

  const existing = await getAgent(id);
  if (existing) {
    throw new ApiError(409, "AGENT_EXISTS", `An agent with id "${id}" already exists.`);
  }

  if (input.modelProvider && !getProvider(input.modelProvider)) {
    throw new ApiError(422, "UNKNOWN_PROVIDER", "The selected model provider is not supported.");
  }

  const [created] = await db
    .insert(agents)
    .values({
      id,
      name: input.name,
      department: input.department,
      category: input.category,
      role: input.role,
      description: input.description,
      systemInstructions: input.systemInstructions ?? "",
      responsibilities: input.responsibilities ?? [],
      capabilities: input.capabilities ?? [],
      status: input.status ?? "planned",
      modelProvider: input.modelProvider ?? null,
      modelName: input.modelName ?? null,
      temperature: input.temperature ?? 0.3,
      maxRetries: input.maxRetries ?? 2,
      canAccessKnowledge: input.canAccessKnowledge ?? true,
      canUseExternalTools: input.canUseExternalTools ?? false,
      canAccessClientData: input.canAccessClientData ?? false,
      requiresApprovalForExternalActions:
        input.requiresApprovalForExternalActions ?? true,
      tools: input.tools ?? ["knowledge.search"],
    })
    .returning();

  if (!created) {
    throw new ApiError(500, "CREATE_FAILED", "The agent could not be created.");
  }

  await recordAudit({
    actor,
    action: "agent.create",
    entityType: "agent",
    entityId: created.id,
    metadata: { name: created.name, department: created.department },
  });

  return created;
}

export async function updateAgent(
  id: string,
  input: AgentUpdateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const existing = await getAgent(id);
  if (!existing) {
    throw new ApiError(404, "AGENT_NOT_FOUND", "Agent not found.");
  }

  if (input.modelProvider && !getProvider(input.modelProvider)) {
    throw new ApiError(422, "UNKNOWN_PROVIDER", "The selected model provider is not supported.");
  }

  const patch: Partial<typeof agents.$inferInsert> = { updatedAt: new Date() };

  for (const key of [
    "name",
    "department",
    "category",
    "role",
    "description",
    "systemInstructions",
    "responsibilities",
    "capabilities",
    "tools",
    "status",
    "modelProvider",
    "modelName",
    "temperature",
    "maxRetries",
    "canAccessKnowledge",
    "canUseExternalTools",
    "canAccessClientData",
    "requiresApprovalForExternalActions",
  ] as const) {
    if (input[key] !== undefined) {
      // Each key has a matching column with the same inferred type.
      (patch as Record<string, unknown>)[key] = input[key];
    }
  }

  const [updated] = await db
    .update(agents)
    .set(patch)
    .where(eq(agents.id, id))
    .returning();

  await recordAudit({
    actor,
    action: "agent.update",
    entityType: "agent",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

export async function setAgentStatus(
  id: string,
  status: AgentStatus,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [updated] = await db
    .update(agents)
    .set({ status, updatedAt: new Date() })
    .where(eq(agents.id, id))
    .returning();

  if (!updated) {
    throw new ApiError(404, "AGENT_NOT_FOUND", "Agent not found.");
  }

  await recordAudit({
    actor,
    action: "agent.status",
    entityType: "agent",
    entityId: id,
    metadata: { status },
  });

  return updated;
}

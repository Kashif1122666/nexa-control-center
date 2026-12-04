import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import {
  agents,
  clients,
  projects,
  taskEvents,
  tasks,
  webArtifacts,
} from "@/db/schema";
import { defaultModelForProvider, resolveDefaultAgentModel } from "@/lib/ai/defaults";
import type { AgentModelConfig } from "@/lib/ai/types";
import { generateArtifactDraft } from "@/lib/artifacts/generate";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { slugify } from "@/lib/format";
import { ApiError } from "@/lib/http";
import type { ArtifactCreateInput } from "@/lib/validation";
import type { ArtifactStatus } from "@/types/domain";

type Actor = Pick<AuthUser, "id" | "role">;

/**
 * Generate a real web artifact (digital business card or one-page website) and
 * store it. The model only supplies a structured spec; `renderArtifact` builds
 * escaped, script-free HTML from it.
 */
export async function createArtifact(input: ArtifactCreateInput, actor: Actor) {
  const db = await getDb();

  let task: typeof tasks.$inferSelect | null = null;
  if (input.taskId) {
    const [row] = await db.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
    if (!row) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");
    task = row;
  }

  if (input.projectId) {
    const [row] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1);
    if (!row) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  if (input.clientId) {
    const [row] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.id, input.clientId))
      .limit(1);
    if (!row) throw new ApiError(404, "CLIENT_NOT_FOUND", "Client not found.");
  }

  const projectId = input.projectId ?? task?.projectId ?? null;
  const clientId = input.clientId ?? task?.clientId ?? null;
  const agentConfig = await resolveGenerationConfig(input, task, actor);

  const draft = await generateArtifactDraft({
    kind: input.kind,
    title: input.title,
    brief: input.brief,
    agentConfig,
  });

  const slug = await allocateSlug(db, input.title);

  const [created] = await db
    .insert(webArtifacts)
    .values({
      taskId: task?.id ?? null,
      projectId,
      clientId,
      kind: input.kind,
      title: input.title,
      slug,
      status: "draft",
      spec: draft.spec as Record<string, unknown>,
      html: draft.html,
      createdById: actor.id,
    })
    .returning();

  if (!created) {
    throw new ApiError(500, "ARTIFACT_CREATE_FAILED", "The artifact could not be stored.");
  }

  if (task) {
    await db.insert(taskEvents).values({
      taskId: task.id,
      type: "artifact_created",
      message: `Generated ${input.kind.replaceAll("_", " ")} “${created.title}”.`,
      actorId: actor.id,
    });
  }

  await recordAudit({
    actor,
    action: "artifact.create",
    entityType: "artifact",
    entityId: created.id,
    metadata: {
      kind: created.kind,
      taskId: created.taskId,
      projectId: created.projectId,
      provider: draft.provider,
      model: draft.model,
      inputTokens: draft.inputTokens,
      outputTokens: draft.outputTokens,
    },
  });

  return created;
}

async function resolveGenerationConfig(
  input: Pick<ArtifactCreateInput, "provider" | "model">,
  task: typeof tasks.$inferSelect | null,
  actor: Actor,
): Promise<AgentModelConfig> {
  const db = await getDb();

  if (input.provider) {
    return {
      modelProvider: input.provider,
      modelName: input.model ?? defaultModelForProvider(input.provider),
      temperature: 0.4,
      maxRetries: 1,
    };
  }

  if (task?.assignedAgentId) {
    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, task.assignedAgentId))
      .limit(1);

    if (agent?.modelProvider) {
      return {
        modelProvider: agent.modelProvider,
        modelName: input.model ?? agent.modelName,
        temperature: Math.min(agent.temperature, 0.7),
        maxRetries: agent.maxRetries,
      };
    }
  }

  const fallback = resolveDefaultAgentModel();
  if (!fallback) {
    throw new ApiError(
      422,
      "PROVIDER_NOT_CONFIGURED",
      `No AI provider is configured. Add GEMINI_API_KEY or grant ${actor.role} access to a configured provider.`,
    );
  }

  return {
    modelProvider: fallback.provider,
    modelName: input.model ?? fallback.model,
    temperature: 0.4,
    maxRetries: 1,
  };
}

async function allocateSlug(
  db: Awaited<ReturnType<typeof getDb>>,
  title: string,
): Promise<string> {
  const base = slugify(title) || "artifact";

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = `${base.slice(0, 40)}-${randomBytes(3).toString("hex")}`;
    const [existing] = await db
      .select({ id: webArtifacts.id })
      .from(webArtifacts)
      .where(eq(webArtifacts.slug, candidate))
      .limit(1);
    if (!existing) return candidate;
  }

  return `${base.slice(0, 20)}-${randomBytes(8).toString("hex")}`;
}

export async function listTaskArtifacts(taskId: string) {
  const db = await getDb();
  return db
    .select()
    .from(webArtifacts)
    .where(eq(webArtifacts.taskId, taskId))
    .orderBy(desc(webArtifacts.createdAt));
}

/** Internal view: every artifact for a project, drafts included. */
export async function listProjectArtifacts(projectId: string) {
  const db = await getDb();
  return db
    .select()
    .from(webArtifacts)
    .where(eq(webArtifacts.projectId, projectId))
    .orderBy(desc(webArtifacts.createdAt));
}

/** Internal view: all artifacts across projects and clients, drafts included. */
export async function listArtifacts() {
  const db = await getDb();
  return db
    .select({
      artifact: webArtifacts,
      projectName: projects.name,
      clientName: clients.name,
    })
    .from(webArtifacts)
    .leftJoin(projects, eq(projects.id, webArtifacts.projectId))
    .leftJoin(clients, eq(clients.id, webArtifacts.clientId))
    .orderBy(desc(webArtifacts.createdAt))
    .limit(200);
}

export async function getArtifact(id: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(webArtifacts)
    .where(eq(webArtifacts.id, id))
    .limit(1);
  return row ?? null;
}

export async function getPublishedArtifactBySlug(slug: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(webArtifacts)
    .where(and(eq(webArtifacts.slug, slug), eq(webArtifacts.status, "published")))
    .limit(1);
  return row ?? null;
}

export async function setArtifactStatus(
  id: string,
  status: ArtifactStatus,
  actor: Actor,
) {
  const db = await getDb();
  const [updated] = await db
    .update(webArtifacts)
    .set({ status, updatedAt: new Date() })
    .where(eq(webArtifacts.id, id))
    .returning();

  if (!updated) throw new ApiError(404, "ARTIFACT_NOT_FOUND", "Artifact not found.");

  await recordAudit({
    actor,
    action: status === "published" ? "artifact.publish" : "artifact.unpublish",
    entityType: "artifact",
    entityId: id,
    metadata: { kind: updated.kind, slug: updated.slug },
  });

  return updated;
}

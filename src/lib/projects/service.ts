import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import {
  clients,
  deliverables,
  milestones,
  projectAgents,
  projectUpdates,
  projects,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import { templateForService } from "@/lib/projects/progress";
import type { ProjectCreateInput } from "@/lib/validation";
import {
  INTERNAL_MILESTONE_STATUSES,
  type MilestoneStatus,
  type ProjectStatus,
} from "@/types/domain";

export async function createProject(
  input: ProjectCreateInput,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();

  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.id, input.clientId))
    .limit(1);
  if (!client) throw new ApiError(422, "CLIENT_NOT_FOUND", "Client not found.");

  const [project] = await db
    .insert(projects)
    .values({
      clientId: input.clientId,
      name: input.name,
      serviceType: input.serviceType,
      description: input.description,
      requirements: input.requirements ?? null,
      status: input.status,
      paymentStatus: input.paymentStatus,
      startDate: input.startDate ? new Date(input.startDate) : null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      budget: input.budget === null || input.budget === undefined ? null : input.budget.toFixed(2),
      createdById: actor.id,
    })
    .returning();

  if (!project) throw new ApiError(500, "CREATE_FAILED", "Could not create the project.");

  const template = templateForService(input.serviceType);
  if (template.length > 0) {
    await db.insert(milestones).values(
      template.map((milestone, index) => ({
        projectId: project.id,
        title: milestone.title,
        description: milestone.description,
        position: index + 1,
        status: "pending" as const,
        clientVisible: true,
      })),
    );
  }

  if (input.agentIds && input.agentIds.length > 0) {
    await db
      .insert(projectAgents)
      .values(
        input.agentIds.map((agentId) => ({ projectId: project.id, agentId })),
      )
      .onConflictDoNothing();
  }

  await recordAudit({
    actor,
    action: "project.create",
    entityType: "project",
    entityId: project.id,
    metadata: { name: project.name, clientId: project.clientId },
  });

  return project;
}

export async function updateProject(
  id: string,
  input: Partial<ProjectCreateInput> & { status?: ProjectStatus },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");

  const patch: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.serviceType !== undefined) patch.serviceType = input.serviceType;
  if (input.description !== undefined) patch.description = input.description;
  if (input.requirements !== undefined) patch.requirements = input.requirements;
  if (input.status !== undefined) patch.status = input.status;
  if (input.paymentStatus !== undefined) patch.paymentStatus = input.paymentStatus;
  if (input.startDate !== undefined) {
    patch.startDate = input.startDate ? new Date(input.startDate) : null;
  }
  if (input.dueDate !== undefined) {
    patch.dueDate = input.dueDate ? new Date(input.dueDate) : null;
  }
  if (input.budget !== undefined) {
    patch.budget = input.budget === null ? null : input.budget.toFixed(2);
  }

  const [updated] = await db
    .update(projects)
    .set(patch)
    .where(eq(projects.id, id))
    .returning();

  await recordAudit({
    actor,
    action: "project.update",
    entityType: "project",
    entityId: id,
    metadata: { fields: Object.keys(patch).filter((key) => key !== "updatedAt") },
  });

  return updated;
}

export async function createMilestone(
  input: {
    projectId: string;
    title: string;
    description?: string | null;
    position?: number;
    status?: MilestoneStatus;
    dueDate?: string | null;
    clientVisible?: boolean;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, input.projectId))
    .limit(1);
  if (!project) throw new ApiError(422, "PROJECT_NOT_FOUND", "Project not found.");

  const [created] = await db
    .insert(milestones)
    .values({
      projectId: input.projectId,
      title: input.title,
      description: input.description ?? null,
      position: input.position ?? 0,
      status: input.status ?? "pending",
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      clientVisible: input.clientVisible ?? true,
    })
    .returning();

  await recordAudit({
    actor,
    action: "milestone.create",
    entityType: "milestone",
    entityId: created?.id,
    metadata: { projectId: input.projectId, title: input.title },
  });

  return created;
}

export async function updateMilestone(
  id: string,
  input: {
    title?: string;
    description?: string | null;
    position?: number;
    status?: MilestoneStatus;
    dueDate?: string | null;
    clientVisible?: boolean;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [existing] = await db.select().from(milestones).where(eq(milestones.id, id)).limit(1);
  if (!existing) throw new ApiError(404, "MILESTONE_NOT_FOUND", "Milestone not found.");

  const patch: Partial<typeof milestones.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.position !== undefined) patch.position = input.position;
  if (input.status !== undefined) {
    if (
      !INTERNAL_MILESTONE_STATUSES.includes(
        input.status as (typeof INTERNAL_MILESTONE_STATUSES)[number],
      )
    ) {
      throw new ApiError(
        403,
        "CLIENT_DECISION_REQUIRED",
        "Only the client can approve or reject a milestone. Set it to Awaiting approval once the work is delivered.",
      );
    }
    if (existing.status === "approved") {
      throw new ApiError(
        409,
        "MILESTONE_ALREADY_APPROVED",
        "This milestone was approved by the client and can no longer be changed here.",
      );
    }
    patch.status = input.status;
    patch.completedAt = null;
  }
  if (input.dueDate !== undefined) {
    patch.dueDate = input.dueDate ? new Date(input.dueDate) : null;
  }
  if (input.clientVisible !== undefined) patch.clientVisible = input.clientVisible;

  const [updated] = await db
    .update(milestones)
    .set(patch)
    .where(eq(milestones.id, id))
    .returning();

  if (input.status === "awaiting_approval") {
    await db
      .update(projects)
      .set({ status: "awaiting_client", updatedAt: new Date() })
      .where(eq(projects.id, existing.projectId));
  }

  await recordAudit({
    actor,
    action: "milestone.update",
    entityType: "milestone",
    entityId: id,
    metadata: { status: input.status, projectId: existing.projectId },
  });

  return updated;
}

export async function addProjectUpdate(
  input: { projectId: string; title: string; body: string; clientVisible: boolean },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [created] = await db
    .insert(projectUpdates)
    .values({
      projectId: input.projectId,
      title: input.title,
      body: input.body,
      clientVisible: input.clientVisible,
      createdById: actor.id,
    })
    .returning();

  await recordAudit({
    actor,
    action: "project.update_posted",
    entityType: "project",
    entityId: input.projectId,
    metadata: { title: input.title, clientVisible: input.clientVisible },
  });

  return created;
}

export async function createDeliverable(
  input: {
    projectId: string;
    milestoneId?: string | null;
    title: string;
    description?: string | null;
    fileUrl?: string | null;
    fileName?: string | null;
    fileMimeType?: string | null;
    fileSize?: number | null;
    fileData?: Uint8Array | null;
    status?: string;
    clientVisible?: boolean;
  },
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [created] = await db
    .insert(deliverables)
    .values({
      projectId: input.projectId,
      milestoneId: input.milestoneId ?? null,
      title: input.title,
      description: input.description ?? null,
      fileUrl: input.fileUrl ?? null,
      fileName: input.fileName ?? null,
      fileMimeType: input.fileMimeType ?? null,
      fileSize: input.fileSize ?? null,
      fileData: input.fileData ?? null,
      status: input.status ?? "draft",
      clientVisible: input.clientVisible ?? true,
    })
    .returning();

  await recordAudit({
    actor,
    action: "deliverable.create",
    entityType: "deliverable",
    entityId: created?.id,
    metadata: { projectId: input.projectId },
  });

  return created;
}

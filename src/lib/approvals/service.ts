import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { approvals, milestones, projectUpdates, taskEvents, tasks } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";
import { notifyFounders } from "@/lib/notifications";
import { canTransitionTask } from "@/types/domain";

export async function decideApproval(input: {
  approvalId: string;
  decision: "approve" | "reject";
  note?: string | null;
  actor: Pick<AuthUser, "id" | "role">;
}) {
  const db = await getDb();
  const [approval] = await db
    .select()
    .from(approvals)
    .where(eq(approvals.id, input.approvalId))
    .limit(1);

  if (!approval) throw new ApiError(404, "APPROVAL_NOT_FOUND", "Approval not found.");
  if (approval.status !== "pending") {
    throw new ApiError(409, "APPROVAL_DECIDED", "This approval has already been decided.");
  }

  const status = input.decision === "approve" ? "approved" : "rejected";

  const [updated] = await db
    .update(approvals)
    .set({
      status,
      decidedById: input.actor.id,
      decisionNote: input.note ?? null,
      decidedAt: new Date(),
    })
    .where(eq(approvals.id, approval.id))
    .returning();

  if (approval.taskId) {
    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, approval.taskId))
      .limit(1);

    if (task) {
      const nextStatus =
        input.decision === "approve" && canTransitionTask(task.status, "assigned")
          ? "assigned"
          : "pending";

      await db
        .update(tasks)
        .set({
          approvalStatus: status,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(tasks.id, task.id));

      await db.insert(taskEvents).values({
        taskId: task.id,
        type: input.decision === "approve" ? "approved" : "rejected",
        message:
          input.decision === "approve"
            ? "Human approval granted. The task can now be executed."
            : `Human approval rejected.${input.note ? ` Note: ${input.note}` : ""}`,
        actorId: input.actor.id,
      });
    }
  }

  if (approval.milestoneId) {
    await db
      .update(milestones)
      .set({
        status: input.decision === "approve" ? "approved" : "in_progress",
        completedAt: input.decision === "approve" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(milestones.id, approval.milestoneId));
  }

  if (approval.projectId) {
    await db.insert(projectUpdates).values({
      projectId: approval.projectId,
      title:
        input.decision === "approve"
          ? "Milestone approved"
          : "Changes requested",
      body:
        input.decision === "approve"
          ? "The approval was granted. Work can continue to the next stage."
          : `The approval was rejected.${input.note ? ` Feedback: ${input.note}` : ""}`,
      clientVisible: true,
      createdById: input.actor.id,
    });
  }

  await notifyFounders({
    title: input.decision === "approve" ? "Approval granted" : "Approval rejected",
    body: `${approval.title} was ${status}.`,
    href: "/approvals",
  });

  await recordAudit({
    actor: input.actor,
    action: `approval.${status}`,
    entityType: "approval",
    entityId: approval.id,
    metadata: {
      type: approval.type,
      taskId: approval.taskId,
      milestoneId: approval.milestoneId,
    },
  });

  return updated;
}

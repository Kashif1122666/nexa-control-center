import { requireApiInternal } from "@/lib/auth/guards";
import { decideApproval } from "@/lib/approvals/service";
import { ApiError, handleApiError, ok, readJson } from "@/lib/http";
import { findPendingTaskApproval } from "@/lib/tasks/service";
import { approvalDecisionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, approvalDecisionSchema);

    const approval = await findPendingTaskApproval(id);
    if (!approval) {
      throw new ApiError(404, "APPROVAL_NOT_FOUND", "No pending approval for this task.");
    }

    const updated = await decideApproval({
      approvalId: approval.id,
      decision: input.decision,
      note: input.note,
      actor,
    });

    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

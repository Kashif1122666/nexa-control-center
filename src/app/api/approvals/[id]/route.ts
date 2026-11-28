import { requireApiInternal } from "@/lib/auth/guards";
import { decideApproval } from "@/lib/approvals/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { approvalDecisionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, approvalDecisionSchema);

    const updated = await decideApproval({
      approvalId: id,
      decision: input.decision,
      note: input.note,
      actor,
    });

    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

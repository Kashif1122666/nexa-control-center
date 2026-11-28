import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { decideMilestoneAsClient } from "@/lib/portal/service";
import { milestoneDecisionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const input = await readJson(request, milestoneDecisionSchema);
    const updated = await decideMilestoneAsClient({
      clientId: actor.clientId,
      milestoneId: id,
      decision: input.decision,
      note: input.note,
      actor,
    });
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

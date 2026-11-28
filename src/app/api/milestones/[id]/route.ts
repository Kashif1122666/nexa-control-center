import { requireApiInternal } from "@/lib/auth/guards";
import { updateMilestone } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { milestoneUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, milestoneUpdateSchema);
    const updated = await updateMilestone(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

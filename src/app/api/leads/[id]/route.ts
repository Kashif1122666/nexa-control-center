import { requireApiInternal } from "@/lib/auth/guards";
import { updateLead } from "@/lib/leads/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { leadUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, leadUpdateSchema);
    const updated = await updateLead(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

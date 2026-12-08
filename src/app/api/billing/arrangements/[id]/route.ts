import { requireApiInternal } from "@/lib/auth/guards";
import { updateArrangement } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { arrangementUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, arrangementUpdateSchema);
    const updated = await updateArrangement(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

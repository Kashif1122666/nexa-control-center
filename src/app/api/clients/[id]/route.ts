import { requireApiInternal } from "@/lib/auth/guards";
import { updateClient } from "@/lib/clients/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { clientUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, clientUpdateSchema);
    const updated = await updateClient(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

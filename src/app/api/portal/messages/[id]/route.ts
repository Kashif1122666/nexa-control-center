import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { addPortalMessage } from "@/lib/portal/service";
import { messageBodySchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const input = await readJson(request, messageBodySchema);
    const created = await addPortalMessage(actor.clientId, id, input.body, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { addPortalArrangementMessage } from "@/lib/portal/billing";
import { portalArrangementMessageSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const input = await readJson(request, portalArrangementMessageSchema);
    const created = await addPortalArrangementMessage(actor.clientId, id, input.body, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

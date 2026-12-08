import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { respondToPortalArrangement } from "@/lib/portal/billing";
import { portalArrangementResponseSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const input = await readJson(request, portalArrangementResponseSchema);
    const updated = await respondToPortalArrangement(actor.clientId, id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

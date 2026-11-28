import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { createPortalConversation } from "@/lib/portal/service";
import { conversationCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiClient();
    const input = await readJson(request, conversationCreateSchema);
    const created = await createPortalConversation(actor.clientId, input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

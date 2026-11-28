import { requireApiClient } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { createPortalTicket } from "@/lib/portal/service";
import { supportTicketSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiClient();
    const input = await readJson(request, supportTicketSchema);
    const created = await createPortalTicket(actor.clientId, input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

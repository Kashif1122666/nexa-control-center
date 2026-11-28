import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { updateTicketStatusAsInternal } from "@/lib/portal/service";
import { ticketStatusSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, ticketStatusSchema);
    const updated = await updateTicketStatusAsInternal(id, input.status, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

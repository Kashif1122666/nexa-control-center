import { requireApiInternal } from "@/lib/auth/guards";
import { convertLeadToClient } from "@/lib/leads/service";
import { handleApiError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const client = await convertLeadToClient(id, actor);
    return ok(client, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

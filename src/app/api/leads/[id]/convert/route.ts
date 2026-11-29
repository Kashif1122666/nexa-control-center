import { requireApiInternal } from "@/lib/auth/guards";
import { convertLeadToClient } from "@/lib/leads/service";
import { assertSameOrigin, handleApiError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const client = await convertLeadToClient(id, actor);
    return ok(client, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

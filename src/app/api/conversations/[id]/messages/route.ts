import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { addInternalMessage } from "@/lib/messages/service";
import { messageBodySchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, messageBodySchema);
    const created = await addInternalMessage(id, input.body, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

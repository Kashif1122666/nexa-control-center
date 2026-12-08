import { requireApiInternal } from "@/lib/auth/guards";
import { addArrangementMessage } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { arrangementMessageSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, arrangementMessageSchema);
    const created = await addArrangementMessage(id, input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

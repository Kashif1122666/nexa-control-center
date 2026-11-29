import { requireApiInternal } from "@/lib/auth/guards";
import { assertSameOrigin, handleApiError, ok } from "@/lib/http";
import { cancelTask } from "@/lib/tasks/service";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const updated = await cancelTask(id, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

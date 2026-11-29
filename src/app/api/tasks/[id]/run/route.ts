import { requireApiInternal } from "@/lib/auth/guards";
import { runTask } from "@/lib/agents/execute";
import { assertSameOrigin, handleApiError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const result = await runTask(id, actor);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

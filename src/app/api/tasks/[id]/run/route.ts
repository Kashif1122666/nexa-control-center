import { requireApiInternal } from "@/lib/auth/guards";
import { runTask } from "@/lib/agents/execute";
import { handleApiError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const result = await runTask(id, actor);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

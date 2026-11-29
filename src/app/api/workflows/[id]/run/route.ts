import { requireApiInternal } from "@/lib/auth/guards";
import { assertSameOrigin, handleApiError, ok } from "@/lib/http";
import { runWorkflow } from "@/lib/workflows/runner";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const result = await runWorkflow(id, { trigger: "manual", actor });
    return ok(result, result.status === "succeeded" ? 200 : 500);
  } catch (error) {
    return handleApiError(error);
  }
}

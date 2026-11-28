import { requireApiInternal } from "@/lib/auth/guards";
import { setAgentStatus } from "@/lib/agents/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { agentStatusSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, agentStatusSchema);
    const updated = await setAgentStatus(id, input.status, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

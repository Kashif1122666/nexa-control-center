import { requireApiInternal } from "@/lib/auth/guards";
import { getAgent, updateAgent } from "@/lib/agents/service";
import { toAgentView } from "@/lib/agents/view";
import { handleApiError, ok, readJson } from "@/lib/http";
import { agentUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    await requireApiInternal();
    const { id } = await context.params;
    const agent = await getAgent(id);
    if (!agent) {
      return handleApiError(new Error("not found"));
    }
    return ok(toAgentView(agent));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, agentUpdateSchema);
    const updated = await updateAgent(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

import { requireApiInternal } from "@/lib/auth/guards";
import { addLeadActivity } from "@/lib/leads/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { leadActivitySchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, leadActivitySchema);
    const created = await addLeadActivity(id, input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

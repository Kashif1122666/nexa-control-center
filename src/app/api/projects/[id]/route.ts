import { requireApiInternal } from "@/lib/auth/guards";
import { updateProject } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { projectUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, projectUpdateSchema);
    const updated = await updateProject(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

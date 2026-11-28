import { requireApiInternal } from "@/lib/auth/guards";
import { addProjectUpdate } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { projectUpdatePostSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, projectUpdatePostSchema);
    const created = await addProjectUpdate({ projectId: id, ...input }, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

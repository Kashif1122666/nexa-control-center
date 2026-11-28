import { requireApiInternal } from "@/lib/auth/guards";
import { createProject } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { projectCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, projectCreateSchema);
    const created = await createProject(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

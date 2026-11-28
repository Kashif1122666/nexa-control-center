import { requireApiInternal } from "@/lib/auth/guards";
import { createMilestone } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { milestoneCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, milestoneCreateSchema);
    const created = await createMilestone(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

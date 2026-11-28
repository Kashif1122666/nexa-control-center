import { requireApiInternal } from "@/lib/auth/guards";
import { createDeliverable } from "@/lib/projects/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { deliverableCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, deliverableCreateSchema);
    const created = await createDeliverable(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

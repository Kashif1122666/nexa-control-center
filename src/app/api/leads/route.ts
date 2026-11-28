import { requireApiInternal } from "@/lib/auth/guards";
import { createLead } from "@/lib/leads/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { leadCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, leadCreateSchema);
    const created = await createLead(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

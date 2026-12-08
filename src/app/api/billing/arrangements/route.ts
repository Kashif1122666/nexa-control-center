import { requireApiInternal } from "@/lib/auth/guards";
import { createArrangement } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { arrangementCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, arrangementCreateSchema);
    const created = await createArrangement(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

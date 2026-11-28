import { requireApiInternal } from "@/lib/auth/guards";
import { createProposal } from "@/lib/proposals/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { proposalCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, proposalCreateSchema);
    const created = await createProposal(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

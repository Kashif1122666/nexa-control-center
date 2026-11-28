import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { createKnowledgeDocument } from "@/lib/knowledge/service";
import { knowledgeCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, knowledgeCreateSchema);
    const created = await createKnowledgeDocument(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

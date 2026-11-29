import { requireApiInternal } from "@/lib/auth/guards";
import { assertSameOrigin, handleApiError, ok, readJson } from "@/lib/http";
import { deleteKnowledgeDocument, updateKnowledgeDocument } from "@/lib/knowledge/service";
import { knowledgeUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, knowledgeUpdateSchema);
    const updated = await updateKnowledgeDocument(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const deleted = await deleteKnowledgeDocument(id, actor);
    return ok(deleted);
  } catch (error) {
    return handleApiError(error);
  }
}

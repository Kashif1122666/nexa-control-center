import { requireApiInternal } from "@/lib/auth/guards";
import { updateInvoice } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { invoiceUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, invoiceUpdateSchema);
    const updated = await updateInvoice(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

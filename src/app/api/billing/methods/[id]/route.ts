import { requireApiInternal } from "@/lib/auth/guards";
import { updatePaymentMethod } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { paymentMethodUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, paymentMethodUpdateSchema);
    const updated = await updatePaymentMethod(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

import { requireApiInternal } from "@/lib/auth/guards";
import { requestPaymentMethod } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { arrangementRequestSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

/**
 * Asking the client how they want to pay. This only records a request and a
 * discussion message; it never records a payment.
 */
export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, arrangementRequestSchema);
    const updated = await requestPaymentMethod(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

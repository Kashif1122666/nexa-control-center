import { requireApiFounder } from "@/lib/auth/guards";
import { reversePayment } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { paymentReverseSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

/**
 * A recorded payment is never deleted or overwritten. A reversal is an explicit,
 * founder-only action that keeps the original row and its audit trail.
 */
export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiFounder();
    const { id } = await context.params;
    const { reason } = await readJson(request, paymentReverseSchema);
    const result = await reversePayment(id, reason, actor);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

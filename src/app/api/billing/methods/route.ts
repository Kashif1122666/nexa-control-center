import { requireApiInternal } from "@/lib/auth/guards";
import { createPaymentMethod } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { paymentMethodCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, paymentMethodCreateSchema);
    const created = await createPaymentMethod(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

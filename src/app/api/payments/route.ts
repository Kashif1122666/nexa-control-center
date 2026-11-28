import { requireApiInternal } from "@/lib/auth/guards";
import { recordPayment } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { paymentCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, paymentCreateSchema);
    const result = await recordPayment(input, actor);
    return ok(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

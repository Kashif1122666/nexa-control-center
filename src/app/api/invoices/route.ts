import { requireApiInternal } from "@/lib/auth/guards";
import { createInvoice } from "@/lib/finance/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { invoiceCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, invoiceCreateSchema);
    const created = await createInvoice(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

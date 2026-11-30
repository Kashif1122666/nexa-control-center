import { listOpenRouterModels } from "@/lib/ai/models";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Internal-only model catalogue for the agent configuration form. The
 * OpenRouter list is public, but it is proxied here so the browser never talks
 * to a provider directly and so the result can be cached server-side.
 */
export async function GET() {
  try {
    await requireApiInternal();
    const models = await listOpenRouterModels();
    return ok({ provider: "openrouter", models });
  } catch (error) {
    return handleApiError(error);
  }
}

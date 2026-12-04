import { checkProvider } from "@/lib/ai/health";
import { recordAudit } from "@/lib/audit";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { aiProviderCheckSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Internal-only provider connection check. Performs a minimal real request so a
 * founder can confirm credentials work before running agent tasks. Failures are
 * returned as data (`ok: false`) and written to the audit log — the endpoint
 * never reports a fabricated success.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, aiProviderCheckSchema);
    const result = await checkProvider({
      provider: input.provider,
      model: input.model,
    });

    await recordAudit({
      actor,
      action: result.ok ? "ai.provider_check_succeeded" : "ai.provider_check_failed",
      entityType: "ai_provider",
      entityId: result.provider,
      metadata: {
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        error: result.error,
      },
    });

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}

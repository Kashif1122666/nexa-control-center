import { defaultModelForProvider, resolveDefaultAgentModel } from "@/lib/ai/defaults";
import { getProvider } from "@/lib/ai/registry";
import { GatewayError } from "@/lib/ai/types";

export type ProviderCheckResult = {
  ok: boolean;
  provider: string | null;
  providerLabel: string | null;
  model: string | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  sample: string | null;
  error: string | null;
};

const PROBE_MESSAGES = [
  { role: "user" as const, content: "Reply with the single word OK. Do not add anything else." },
];

/**
 * Perform a minimal, real provider request.
 *
 * This is the diagnostic used by `POST /api/ai/check` and `npm run ai:check`.
 * It never fabricates success: an unconfigured provider, a timeout or a provider
 * error is returned as `ok: false` with the real message.
 */
export async function checkProvider(options: {
  provider?: string | null;
  model?: string | null;
} = {}): Promise<ProviderCheckResult> {
  const requested = options.provider?.trim() || null;
  const fallback = resolveDefaultAgentModel();
  const adapter = getProvider(requested ?? fallback?.provider ?? "");

  const base: ProviderCheckResult = {
    ok: false,
    provider: requested ?? fallback?.provider ?? null,
    providerLabel: adapter?.label ?? null,
    model: options.model?.trim() || (adapter ? defaultModelForProvider(adapter.id) : null),
    latencyMs: null,
    inputTokens: null,
    outputTokens: null,
    sample: null,
    error: null,
  };

  if (!adapter) {
    return {
      ...base,
      error: requested
        ? `Unknown provider "${requested}".`
        : "No AI provider is configured on this server.",
    };
  }

  if (adapter.id === "simulated") {
    return {
      ...base,
      error:
        "The simulated adapter is not a real provider and cannot be checked. Configure a real provider.",
    };
  }

  if (!adapter.isConfigured()) {
    return {
      ...base,
      error: `${adapter.label} is not configured. Missing: ${
        adapter.missingConfig().join(", ") || "credentials"
      }.`,
    };
  }

  const startedAt = Date.now();

  try {
    const result = await adapter.complete({
      model: base.model,
      messages: PROBE_MESSAGES,
      temperature: 0,
      maxTokens: 512,
      timeoutMs: 30_000,
    });

    return {
      ...base,
      ok: true,
      provider: result.provider,
      model: result.model,
      latencyMs: Date.now() - startedAt,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      sample: result.text.trim().slice(0, 200),
    };
  } catch (error) {
    return {
      ...base,
      latencyMs: Date.now() - startedAt,
      error:
        error instanceof GatewayError
          ? `${error.code}: ${error.message}`
          : "The provider check failed unexpectedly.",
    };
  }
}

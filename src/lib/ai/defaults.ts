import { getProvider } from "@/lib/ai/registry";
import type { ProviderId } from "@/lib/ai/types";

/**
 * Order used when `DEFAULT_AI_PROVIDER` is not set. Gemini comes first because
 * its free tier is the zero-cost default for this project; the rest are honest
 * fallbacks for whichever credentials are actually present on the server.
 *
 * The simulated adapter is deliberately excluded: a default must never be fake.
 */
const DEFAULT_PROVIDER_PRIORITY: ProviderId[] = [
  "gemini",
  "openai",
  "openrouter",
  "anthropic",
  "openai-compatible",
];

const MODEL_ENV_KEYS: Record<ProviderId, string | null> = {
  gemini: "GEMINI_MODEL",
  openai: "OPENAI_MODEL",
  openrouter: "OPENROUTER_MODEL",
  anthropic: "ANTHROPIC_MODEL",
  "openai-compatible": "OPENAI_COMPATIBLE_MODEL",
  simulated: null,
};

export type DefaultAgentModel = {
  provider: ProviderId;
  model: string | null;
};

function resolveModel(adapter: {
  id: ProviderId;
  defaultModel: string;
}): string | null {
  const envKey = MODEL_ENV_KEYS[adapter.id];
  return (
    process.env.DEFAULT_AI_MODEL?.trim() ||
    (envKey ? process.env[envKey]?.trim() : undefined) ||
    adapter.defaultModel ||
    null
  );
}

/**
 * Pick the provider/model that new and unconfigured agents should use.
 *
 * Reads the environment at call time (never at import time) so the seed script,
 * the settings page and the diagnostic endpoint all see the same live values.
 * Returns null when no real provider is configured — callers must then fail
 * honestly rather than fabricate output.
 */
export function resolveDefaultAgentModel(): DefaultAgentModel | null {
  const explicit = process.env.DEFAULT_AI_PROVIDER?.trim();

  if (explicit) {
    const adapter = getProvider(explicit);
    if (!adapter || adapter.id === "simulated") {
      console.warn(`[ai] DEFAULT_AI_PROVIDER="${explicit}" is not a supported real provider.`);
      return null;
    }
    if (!adapter.isConfigured()) {
      console.warn(
        `[ai] DEFAULT_AI_PROVIDER="${explicit}" is set but not configured. Missing: ${
          adapter.missingConfig().join(", ") || "credentials"
        }.`,
      );
      return null;
    }
    return { provider: adapter.id, model: resolveModel(adapter) };
  }

  for (const id of DEFAULT_PROVIDER_PRIORITY) {
    const adapter = getProvider(id);
    if (adapter?.isConfigured()) {
      return { provider: adapter.id, model: resolveModel(adapter) };
    }
  }

  return null;
}

/** Human-readable model used when an explicit model is not supplied. */
export function defaultModelForProvider(providerId: string): string | null {
  const adapter = getProvider(providerId);
  if (!adapter) return null;
  return resolveModel(adapter);
}

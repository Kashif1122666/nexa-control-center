import { getProvider, getProviderSummaries } from "@/lib/ai/registry";
import {
  GatewayError,
  type AgentModelConfig,
  type ChatMessage,
  type CompletionResult,
} from "@/lib/ai/types";

const MAX_RETRIES = 5;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function describeAgentProvider(config: AgentModelConfig): {
  providerId: string | null;
  providerLabel: string | null;
  model: string | null;
  configured: boolean;
  missing: string[];
  reason: string | null;
} {
  if (!config.modelProvider) {
    return {
      providerId: null,
      providerLabel: null,
      model: null,
      configured: false,
      missing: [],
      reason: "No model provider has been selected for this agent.",
    };
  }

  const adapter = getProvider(config.modelProvider);
  if (!adapter) {
    return {
      providerId: config.modelProvider,
      providerLabel: null,
      model: config.modelName,
      configured: false,
      missing: [],
      reason: `Unknown provider "${config.modelProvider}".`,
    };
  }

  const missing = adapter.missingConfig();
  return {
    providerId: adapter.id,
    providerLabel: adapter.label,
    model: config.modelName ?? adapter.defaultModel,
    configured: adapter.isConfigured(),
    missing,
    reason: adapter.isConfigured()
      ? null
      : `Missing configuration: ${missing.join(", ") || "unknown"}`,
  };
}

/**
 * The single entry point for model calls. Agent code never talks to a provider
 * SDK directly, which keeps provider replacement and auditing straightforward.
 */
export async function completeWithAgent(
  config: AgentModelConfig,
  messages: ChatMessage[],
  options: { maxTokens?: number; timeoutMs?: number } = {},
): Promise<CompletionResult> {
  if (!config.modelProvider) {
    throw new GatewayError(
      "PROVIDER_NOT_CONFIGURED",
      "No model provider is configured for this agent. Open the agent profile and select a provider.",
    );
  }

  const adapter = getProvider(config.modelProvider);
  if (!adapter) {
    throw new GatewayError(
      "PROVIDER_UNKNOWN",
      `The configured provider "${config.modelProvider}" is not supported.`,
      config.modelProvider,
    );
  }

  if (!adapter.isConfigured()) {
    throw new GatewayError(
      "PROVIDER_NOT_CONFIGURED",
      `${adapter.label} is not configured on this server. Missing: ${
        adapter.missingConfig().join(", ") || "credentials"
      }.`,
      adapter.id,
    );
  }

  const retries = Math.max(0, Math.min(config.maxRetries, MAX_RETRIES));
  const timeoutMs = options.timeoutMs ?? Number(process.env.AI_TIMEOUT_MS ?? 60_000);
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await adapter.complete({
        model: config.modelName,
        messages,
        temperature: config.temperature,
        maxTokens: options.maxTokens,
        timeoutMs,
      });
    } catch (error) {
      lastError = error;
      const retryable = error instanceof GatewayError && error.retryable;

      if (!retryable || attempt === retries) break;
      await sleep(400 * 2 ** attempt);
    }
  }

  throw lastError;
}

export function providerStatusForApi() {
  return getProviderSummaries().map((provider) => ({
    id: provider.id,
    label: provider.label,
    configured: provider.configured,
    missing: provider.missing,
    defaultModel: provider.defaultModel,
    docs: provider.docs,
  }));
}

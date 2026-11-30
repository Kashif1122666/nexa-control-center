import { estimateCostUsd } from "@/lib/ai/costs";
import {
  GatewayError,
  type CompletionRequest,
  type CompletionResult,
  type ProviderAdapter,
  type ProviderId,
} from "@/lib/ai/types";
import { postJson, readNumber } from "@/lib/ai/providers/shared";

type CompatibleOptions = {
  id: ProviderId;
  label: string;
  docs: string;
  defaultModel: string;
  baseUrl: () => string | null;
  apiKey: () => string | null;
  apiKeyEnv: string;
  baseUrlEnv: string;
  apiKeyOptional?: boolean;
  extraHeaders?: () => Record<string, string>;
};

/**
 * Adapter for OpenAI's chat-completions API and compatible third-party APIs.
 */
export function createOpenAICompatibleAdapter(
  options: CompatibleOptions,
): ProviderAdapter {
  return {
    id: options.id,
    label: options.label,
    defaultModel: options.defaultModel,
    docs: options.docs,
    isConfigured: () =>
      Boolean(options.baseUrl() && (options.apiKey() || options.apiKeyOptional)),
    missingConfig: () => {
      const missing: string[] = [];
      if (!options.baseUrl()) missing.push(options.baseUrlEnv);
      if (!options.apiKey() && !options.apiKeyOptional) missing.push(options.apiKeyEnv);
      return missing;
    },
    async complete(request: CompletionRequest): Promise<CompletionResult> {
      const baseUrl = options.baseUrl();
      const apiKey = options.apiKey();
      if (!baseUrl || (!apiKey && !options.apiKeyOptional)) {
        throw new GatewayError(
          "PROVIDER_NOT_CONFIGURED",
          `${options.label} is not configured.`,
          options.id,
        );
      }

      const model = request.model || options.defaultModel;
      const timeoutMs = request.timeoutMs ?? 60_000;

      const payload = await postJson(
        options.label,
        `${baseUrl.replace(/\/$/, "")}/chat/completions`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
            ...(options.extraHeaders?.() ?? {}),
          },
          body: JSON.stringify({
            model,
            messages: request.messages,
            temperature: request.temperature ?? 0.3,
            max_tokens: request.maxTokens ?? 1200,
          }),
        },
        timeoutMs,
      );

      const data = payload as {
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
      };

      const content = data.choices?.[0]?.message?.content;
      const text =
        typeof content === "string"
          ? content
          : Array.isArray(content)
            ? content
                .map((part) =>
                  typeof part === "object" && part && "text" in part
                    ? String((part as { text: unknown }).text)
                    : "",
                )
                .join("")
            : "";

      if (!text) {
        throw new GatewayError(
          "INVALID_RESPONSE",
          `${options.label} returned no text content.`,
          options.id,
        );
      }

      const inputTokens = readNumber(data.usage?.prompt_tokens);
      const outputTokens = readNumber(data.usage?.completion_tokens);

      return {
        text,
        provider: options.id,
        model,
        inputTokens,
        outputTokens,
        costUsd: estimateCostUsd(model, inputTokens, outputTokens),
      };
    },
  };
}

export const openaiAdapter = createOpenAICompatibleAdapter({
  id: "openai",
  label: "OpenAI",
  docs: "https://platform.openai.com/docs/api-reference/chat",
  defaultModel: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
  baseUrl: () => process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  apiKey: () => process.env.OPENAI_API_KEY ?? null,
  apiKeyEnv: "OPENAI_API_KEY",
  baseUrlEnv: "OPENAI_BASE_URL",
});

export const openAICompatibleAdapter = createOpenAICompatibleAdapter({
  id: "openai-compatible",
  label: "OpenAI-compatible endpoint",
  docs: "https://platform.openai.com/docs/api-reference/chat",
  defaultModel: process.env.OPENAI_COMPATIBLE_MODEL ?? "default",
  baseUrl: () => process.env.OPENAI_COMPATIBLE_BASE_URL ?? null,
  apiKey: () => process.env.OPENAI_COMPATIBLE_API_KEY ?? null,
  apiKeyEnv: "OPENAI_COMPATIBLE_API_KEY",
  baseUrlEnv: "OPENAI_COMPATIBLE_BASE_URL",
  apiKeyOptional: true,
});

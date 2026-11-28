import { estimateCostUsd } from "@/lib/ai/costs";
import {
  GatewayError,
  type CompletionRequest,
  type CompletionResult,
  type ProviderAdapter,
} from "@/lib/ai/types";
import { postJson, readNumber } from "@/lib/ai/providers/shared";

export const anthropicAdapter: ProviderAdapter = {
  id: "anthropic",
  label: "Anthropic",
  defaultModel: "claude-sonnet-4-20250514",
  docs: "https://docs.anthropic.com/en/api/messages",
  isConfigured: () => Boolean(process.env.ANTHROPIC_API_KEY),
  missingConfig: () => (process.env.ANTHROPIC_API_KEY ? [] : ["ANTHROPIC_API_KEY"]),
  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new GatewayError(
        "PROVIDER_NOT_CONFIGURED",
        "Anthropic is not configured.",
        "anthropic",
      );
    }

    const model =
      request.model || process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
    const system = request.messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");

    const messages = request.messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
      }));

    if (messages.length === 0) {
      throw new GatewayError(
        "INVALID_RESPONSE",
        "Anthropic requires at least one user message.",
        "anthropic",
      );
    }

    const payload = await postJson(
      "Anthropic",
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          system: system || undefined,
          messages,
          temperature: request.temperature ?? 0.3,
          max_tokens: request.maxTokens ?? 1200,
        }),
      },
      request.timeoutMs ?? 60_000,
    );

    const data = payload as {
      content?: Array<{ type?: string; text?: unknown }>;
      usage?: { input_tokens?: unknown; output_tokens?: unknown };
    };

    const text = (data.content ?? [])
      .filter((block) => block.type === "text" && typeof block.text === "string")
      .map((block) => String(block.text))
      .join("\n");

    if (!text) {
      throw new GatewayError(
        "INVALID_RESPONSE",
        "Anthropic returned no text content.",
        "anthropic",
      );
    }

    const inputTokens = readNumber(data.usage?.input_tokens);
    const outputTokens = readNumber(data.usage?.output_tokens);

    return {
      text,
      provider: "anthropic",
      model,
      inputTokens,
      outputTokens,
      costUsd: estimateCostUsd(model, inputTokens, outputTokens),
    };
  },
};

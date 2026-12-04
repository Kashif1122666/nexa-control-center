import { estimateCostUsd } from "@/lib/ai/costs";
import {
  GatewayError,
  type CompletionRequest,
  type CompletionResult,
  type ProviderAdapter,
} from "@/lib/ai/types";
import { postJson, readNumber } from "@/lib/ai/providers/shared";

export const geminiAdapter: ProviderAdapter = {
  id: "gemini",
  label: "Google Gemini",
  defaultModel: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  docs: "https://ai.google.dev/api/generate-content",
  isConfigured: () => Boolean(process.env.GEMINI_API_KEY),
  missingConfig: () => (process.env.GEMINI_API_KEY ? [] : ["GEMINI_API_KEY"]),
  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new GatewayError(
        "PROVIDER_NOT_CONFIGURED",
        "Google Gemini is not configured.",
        "gemini",
      );
    }

    const model =
      request.model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const systemText = request.messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");

    const contents = request.messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));

    if (contents.length === 0) {
      throw new GatewayError(
        "INVALID_RESPONSE",
        "Gemini requires at least one user message.",
        "gemini",
      );
    }

    const payload = await postJson(
      "Google Gemini",
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: systemText ? { parts: [{ text: systemText }] } : undefined,
          contents,
          generationConfig: {
            temperature: request.temperature ?? 0.3,
            maxOutputTokens: request.maxTokens ?? 1200,
          },
        }),
      },
      request.timeoutMs ?? 60_000,
    );

    const data = payload as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: unknown }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: unknown;
        candidatesTokenCount?: unknown;
      };
    };

    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");

    if (!text) {
      throw new GatewayError(
        "INVALID_RESPONSE",
        "Gemini returned no text content. The prompt may have been blocked.",
        "gemini",
      );
    }

    const inputTokens = readNumber(data.usageMetadata?.promptTokenCount);
    const outputTokens = readNumber(data.usageMetadata?.candidatesTokenCount);

    return {
      text,
      provider: "gemini",
      model,
      inputTokens,
      outputTokens,
      costUsd: estimateCostUsd(model, inputTokens, outputTokens),
    };
  },
};

import { createOpenAICompatibleAdapter } from "@/lib/ai/providers/openai";

/**
 * OpenRouter exposes an OpenAI-compatible chat-completions API in front of
 * hundreds of models. The adapter keeps the same contract as every other
 * provider; the model slug is chosen per agent (or via OPENROUTER_MODEL).
 */
export const openRouterAdapter = createOpenAICompatibleAdapter({
  id: "openrouter",
  label: "OpenRouter",
  docs: "https://openrouter.ai/docs",
  defaultModel: process.env.OPENROUTER_MODEL ?? "liquid/lfm-3-1.7b:free",
  baseUrl: () => process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
  apiKey: () => process.env.OPENROUTER_API_KEY ?? null,
  apiKeyEnv: "OPENROUTER_API_KEY",
  baseUrlEnv: "OPENROUTER_BASE_URL",
  extraHeaders: () => ({
    "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "http://127.0.0.1:3000",
    "X-Title": process.env.OPENROUTER_APP_NAME ?? "Nexa Labs",
  }),
});

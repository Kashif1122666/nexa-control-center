import {
  GatewayError,
  type CompletionRequest,
  type CompletionResult,
  type ProviderAdapter,
} from "@/lib/ai/types";

/**
 * Explicitly-labelled simulation adapter for local development and automated
 * tests. It never claims to be a real model and must be enabled with
 * ALLOW_SIMULATED_AI=true. It is never selected implicitly.
 */
export const simulatedAdapter: ProviderAdapter = {
  id: "simulated",
  label: "Simulation (development only)",
  defaultModel: "simulation",
  docs: "Internal test adapter. No network request is made.",
  isConfigured: () => process.env.ALLOW_SIMULATED_AI === "true",
  missingConfig: () =>
    process.env.ALLOW_SIMULATED_AI === "true" ? [] : ["ALLOW_SIMULATED_AI"],
  async complete(request: CompletionRequest): Promise<CompletionResult> {
    if (process.env.ALLOW_SIMULATED_AI !== "true") {
      throw new GatewayError(
        "PROVIDER_NOT_CONFIGURED",
        "Simulated AI is disabled. Set ALLOW_SIMULATED_AI=true only for development or tests.",
        "simulated",
      );
    }

    const lastUser = [...request.messages]
      .reverse()
      .find((message) => message.role === "user");

    const summary = (lastUser?.content ?? "No input")
      .replace(/\s+/g, " ")
      .slice(0, 160);

    return {
      text:
        "[SIMULATED OUTPUT — no AI provider was called]\n\n" +
        `Received task: ${summary}\n\n` +
        "This response exists so the execution pipeline can be tested without provider credentials. " +
        "Configure OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY or an OpenAI-compatible endpoint for real output.",
      provider: "simulated",
      model: "simulation",
      inputTokens: null,
      outputTokens: null,
      costUsd: 0,
    };
  },
};

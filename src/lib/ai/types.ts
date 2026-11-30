export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type CompletionRequest = {
  model?: string | null;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export type CompletionResult = {
  text: string;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  rawUsage?: Record<string, unknown>;
};

export type ProviderId =
  | "openai"
  | "openrouter"
  | "anthropic"
  | "gemini"
  | "openai-compatible"
  | "simulated";

export type ProviderSummary = {
  id: ProviderId;
  label: string;
  configured: boolean;
  missing: string[];
  defaultModel: string;
  docs: string;
};

export interface ProviderAdapter {
  id: ProviderId;
  label: string;
  defaultModel: string;
  docs: string;
  isConfigured: () => boolean;
  missingConfig: () => string[];
  complete: (request: CompletionRequest) => Promise<CompletionResult>;
}

export type AgentModelConfig = {
  modelProvider: string | null;
  modelName: string | null;
  temperature: number;
  maxRetries: number;
};

export class GatewayError extends Error {
  constructor(
    public readonly code:
      | "PROVIDER_NOT_CONFIGURED"
      | "PROVIDER_UNKNOWN"
      | "TIMEOUT"
      | "RATE_LIMITED"
      | "PROVIDER_ERROR"
      | "INVALID_RESPONSE",
    message: string,
    public readonly provider?: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

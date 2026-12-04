import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultModelForProvider, resolveDefaultAgentModel } from "@/lib/ai/defaults";
import { checkProvider } from "@/lib/ai/health";

const PROVIDER_ENV_KEYS = [
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENAI_COMPATIBLE_API_KEY",
  "OPENAI_COMPATIBLE_BASE_URL",
  "DEFAULT_AI_PROVIDER",
  "DEFAULT_AI_MODEL",
] as const;

beforeEach(() => {
  for (const key of PROVIDER_ENV_KEYS) vi.stubEnv(key, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("default agent provider resolution", () => {
  it("returns null when no real provider is configured", () => {
    expect(resolveDefaultAgentModel()).toBeNull();
  });

  it("prefers Gemini when its key is present", () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("DEFAULT_AI_MODEL", "gemini-test-model");

    expect(resolveDefaultAgentModel()).toEqual({
      provider: "gemini",
      model: "gemini-test-model",
    });
  });

  it("uses Gemini before other configured providers", () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");

    expect(resolveDefaultAgentModel()?.provider).toBe("gemini");
  });

  it("honours an explicit DEFAULT_AI_PROVIDER", () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("DEFAULT_AI_PROVIDER", "openai");
    vi.stubEnv("DEFAULT_AI_MODEL", "gpt-test");

    expect(resolveDefaultAgentModel()).toEqual({
      provider: "openai",
      model: "gpt-test",
    });
  });

  it("never selects the simulated adapter as a default", () => {
    vi.stubEnv("DEFAULT_AI_PROVIDER", "simulated");
    expect(resolveDefaultAgentModel()).toBeNull();
  });

  it("returns null when the explicit provider is not configured", () => {
    vi.stubEnv("DEFAULT_AI_PROVIDER", "gemini");
    expect(resolveDefaultAgentModel()).toBeNull();
  });

  it("does not resolve a model for an unknown provider", () => {
    expect(defaultModelForProvider("does-not-exist")).toBeNull();
  });
});

describe("provider connection check", () => {
  it("fails honestly for an unknown provider", async () => {
    const result = await checkProvider({ provider: "not-a-provider" });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Unknown provider");
    expect(result.latencyMs).toBeNull();
  });

  it("refuses to check the simulated adapter", async () => {
    vi.stubEnv("ALLOW_SIMULATED_AI", "true");
    const result = await checkProvider({ provider: "simulated" });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("not a real provider");
    vi.unstubAllEnvs();
  });

  it("reports missing credentials without making a request", async () => {
    const result = await checkProvider({ provider: "gemini" });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("not configured");
    expect(result.latencyMs).toBeNull();
  });
});

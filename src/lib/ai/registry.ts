import type {
  ProviderAdapter,
  ProviderId,
  ProviderSummary,
} from "@/lib/ai/types";
import { anthropicAdapter } from "@/lib/ai/providers/anthropic";
import { geminiAdapter } from "@/lib/ai/providers/gemini";
import {
  openaiAdapter,
  openAICompatibleAdapter,
} from "@/lib/ai/providers/openai";
import { openRouterAdapter } from "@/lib/ai/providers/openrouter";
import { simulatedAdapter } from "@/lib/ai/providers/simulated";

const adapters: ProviderAdapter[] = [
  openaiAdapter,
  openRouterAdapter,
  anthropicAdapter,
  geminiAdapter,
  openAICompatibleAdapter,
  simulatedAdapter,
];

export function getProvider(id: string): ProviderAdapter | null {
  return adapters.find((adapter) => adapter.id === id) ?? null;
}

export function getProviderSummaries(): ProviderSummary[] {
  return adapters.map((adapter) => ({
    id: adapter.id as ProviderId,
    label: adapter.label,
    configured: adapter.isConfigured(),
    missing: adapter.missingConfig(),
    defaultModel: adapter.defaultModel,
    docs: adapter.docs,
  }));
}

export function configuredProviderCount(): number {
  return adapters.filter((adapter) => adapter.isConfigured()).length;
}

export const supportedProviderIds = adapters.map((adapter) => adapter.id);

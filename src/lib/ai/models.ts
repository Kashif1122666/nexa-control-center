export type OpenRouterModel = {
  id: string;
  name: string;
  contextLength: number | null;
  free: boolean;
};

const MODELS_URL = "https://openrouter.ai/api/v1/models";
const CACHE_TTL_MS = 10 * 60 * 1000;

let cache: { fetchedAt: number; models: OpenRouterModel[] } | null = null;

type RawModel = {
  id?: unknown;
  name?: unknown;
  context_length?: unknown;
  pricing?: { prompt?: unknown; completion?: unknown };
};

/**
 * OpenRouter publishes its model catalogue publicly, so no key is needed to
 * list models. The result is cached in-process to keep agent pages fast and to
 * avoid hammering the upstream endpoint. When the catalogue is unreachable we
 * return the last good copy (or an empty list) rather than failing the page.
 */
export async function listOpenRouterModels(): Promise<OpenRouterModel[]> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.models;
  }

  try {
    const response = await fetch(MODELS_URL, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { data?: RawModel[] };
    const models = (payload.data ?? [])
      .filter((raw): raw is RawModel & { id: string } => {
        return typeof raw.id === "string" && raw.id.length > 0;
      })
      .map((raw) => {
        const prompt = Number(raw.pricing?.prompt ?? "0");
        const completion = Number(raw.pricing?.completion ?? "0");
        return {
          id: raw.id,
          name: typeof raw.name === "string" ? raw.name : raw.id,
          contextLength:
            typeof raw.context_length === "number" ? raw.context_length : null,
          free: prompt === 0 && completion === 0,
        } satisfies OpenRouterModel;
      })
      .sort((a, b) => {
        if (a.free !== b.free) return a.free ? -1 : 1;
        return a.id.localeCompare(b.id);
      });

    cache = { fetchedAt: Date.now(), models };
    return models;
  } catch (error) {
    console.warn(
      "[ai] could not load the OpenRouter model catalogue:",
      (error as Error).message,
    );
    return cache?.models ?? [];
  }
}

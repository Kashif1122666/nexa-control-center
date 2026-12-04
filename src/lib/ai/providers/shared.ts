import { GatewayError } from "@/lib/ai/types";

export async function postJson(
  provider: string,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    if ((error as Error).name === "TimeoutError") {
      throw new GatewayError(
        "TIMEOUT",
        `The ${provider} request timed out after ${timeoutMs}ms.`,
        provider,
        true,
      );
    }
    const cause = (error as { cause?: { code?: unknown; message?: unknown } }).cause;
    const causeCode =
      cause && typeof cause.code === "string" && cause.code ? ` (${cause.code})` : "";
    throw new GatewayError(
      "PROVIDER_ERROR",
      `Could not reach ${provider}${causeCode}. Check network access and provider configuration.`,
      provider,
      true,
    );
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    const detail = body.replace(/\s+/g, " ").slice(0, 300);
    const retryable = response.status === 429 || response.status >= 500;
    throw new GatewayError(
      response.status === 429 ? "RATE_LIMITED" : "PROVIDER_ERROR",
      `${provider} returned HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
      provider,
      retryable,
    );
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new GatewayError(
      "INVALID_RESPONSE",
      `${provider} returned a response that was not valid JSON.`,
      provider,
      false,
    );
  }
}

export function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function readString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

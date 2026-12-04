"use client";

import { useState } from "react";

import { buttonClass } from "@/components/ui/button";

type ProviderCheckResult = {
  ok: boolean;
  provider: string | null;
  providerLabel: string | null;
  model: string | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  sample: string | null;
  error: string | null;
};

type ApiResponse = {
  data?: ProviderCheckResult;
  error?: { message?: string };
};

/**
 * Runs a real, minimal completion against one configured provider and shows the
 * actual latency/model or the real error. It never reports success on failure.
 */
export function ProviderCheckButton({
  provider,
  model,
}: {
  provider: string;
  model: string;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ProviderCheckResult | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setRequestError(null);
    setResult(null);

    try {
      const response = await fetch("/api/ai/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, model }),
      });

      let json: ApiResponse = {};
      try {
        json = (await response.json()) as ApiResponse;
      } catch {
        // Fall through to the generic error below.
      }

      if (!response.ok || !json.data) {
        setRequestError(json.error?.message ?? "The provider check could not be started.");
        return;
      }

      setResult(json.data);
    } catch (error) {
      setRequestError((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={buttonClass("secondary", "sm")}
      >
        {pending ? "Testing…" : "Test connection"}
      </button>

      {result?.ok && (
        <p className="mt-2 text-xs text-emerald-300">
          OK · {result.model} · {result.latencyMs ?? "?"} ms
          {result.sample ? ` · “${result.sample}”` : ""}
        </p>
      )}

      {result && !result.ok && (
        <p className="mt-2 text-xs text-red-300">{result.error}</p>
      )}

      {requestError && <p className="mt-2 text-xs text-red-300">{requestError}</p>}
    </div>
  );
}

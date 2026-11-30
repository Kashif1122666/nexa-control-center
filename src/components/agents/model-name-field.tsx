"use client";

import { useEffect, useId, useState } from "react";

import { Field, inputClass } from "@/components/ui/card";
import type { OpenRouterModel } from "@/lib/ai/models";

type CatalogueState = "loading" | "ready" | "error";

/**
 * Free-text model field with a datalist populated from the live OpenRouter
 * catalogue, so any of the hundreds of hosted models can be selected while
 * still allowing an arbitrary provider slug.
 */
export function ModelNameField({
  defaultValue,
}: {
  defaultValue: string | null;
}) {
  const listId = `model-options-${useId().replace(/:/g, "")}`;
  const [models, setModels] = useState<OpenRouterModel[]>([]);
  const [state, setState] = useState<CatalogueState>("loading");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/ai/models", { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as {
          data?: { models?: OpenRouterModel[] };
        };
      })
      .then((payload) => {
        if (cancelled) return;
        setModels(payload.data?.models ?? []);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const freeCount = models.filter((model) => model.free).length;
  const hint =
    state === "ready"
      ? `${models.length} OpenRouter models available (${freeCount} free). Pick one or type any model slug.`
      : state === "loading"
        ? "Loading the OpenRouter model catalogue…"
        : "Type any provider model slug. The OpenRouter catalogue could not be loaded.";

  return (
    <Field label="Model name" hint={hint}>
      <input
        name="modelName"
        list={listId}
        defaultValue={defaultValue ?? ""}
        placeholder="openai/gpt-4.1-mini"
        autoComplete="off"
        className={inputClass}
      />
      <datalist id={listId}>
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
            {model.free ? " (free)" : ""}
          </option>
        ))}
      </datalist>
    </Field>
  );
}

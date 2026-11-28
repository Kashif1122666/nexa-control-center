"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

export function LoginForm({
  portal = false,
  devHint,
}: {
  portal?: boolean;
  devHint?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
          portal,
        }),
      });

      const json = (await response.json()) as {
        data?: { redirect?: string };
        error?: { message?: string };
      };

      if (!response.ok) {
        throw new Error(json.error?.message ?? "Sign in failed.");
      }

      toast.push({ title: "Signed in", tone: "success" });
      router.push(json.data?.redirect ?? (portal ? "/portal" : "/"));
      router.refresh();
    } catch (caught) {
      const message = (caught as Error).message;
      setError(message);
      toast.push({ title: "Sign in failed", description: message, tone: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">
          Email
        </span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
          placeholder={portal ? "you@company.com" : "founder@nexalabs.local"}
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">
          Password
        </span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          className={inputClass}
          placeholder="••••••••"
        />
      </label>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={buttonClass("primary", "md", "w-full")}
      >
        {pending ? "Signing in…" : portal ? "Open client portal" : "Open control center"}
      </button>

      {devHint && (
        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-5 text-amber-200/80">
          <p className="font-semibold text-amber-200">Development credentials</p>
          <p className="mt-1 whitespace-pre-line">{devHint}</p>
          <p className="mt-1 text-amber-200/50">
            Set FOUNDER_PASSWORD / DEMO_CLIENT_PASSWORD before production use.
          </p>
        </div>
      )}
    </form>
  );
}

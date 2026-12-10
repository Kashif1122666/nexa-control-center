"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { buttonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/format";

type ApiResponse = {
  data?: unknown;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ path?: Array<string | number>; message?: string }>;
  };
};

export function formDataToObject(form: HTMLFormElement): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  const checkboxGroups = new Map<string, HTMLInputElement[]>();
  for (const element of Array.from(form.elements)) {
    if (
      element instanceof HTMLInputElement &&
      element.type === "checkbox" &&
      element.name
    ) {
      checkboxGroups.set(element.name, [
        ...(checkboxGroups.get(element.name) ?? []),
        element,
      ]);
    }
  }

  for (const [name, group] of checkboxGroups) {
    data[name] =
      group.length > 1
        ? group.filter((input) => input.checked).map((input) => input.value)
        : (group[0]?.checked ?? false);
  }

  for (const element of Array.from(form.elements)) {
    if (
      !(
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement
      )
    ) {
      continue;
    }

    const name = element.name;
    if (!name) continue;

    if (element instanceof HTMLInputElement && element.type === "checkbox") {
      continue;
    }

    if (element instanceof HTMLInputElement && element.type === "radio") {
      if (element.checked) data[name] = element.value;
      continue;
    }

    if (element instanceof HTMLSelectElement && element.multiple) {
      data[name] = Array.from(element.selectedOptions).map(
        (option) => option.value,
      );
      continue;
    }

    if (element instanceof HTMLInputElement && element.type === "number") {
      data[name] = element.value === "" ? null : Number(element.value);
      continue;
    }

    if (element.dataset.json === "true") {
      try {
        data[name] = JSON.parse(element.value);
      } catch {
        data[name] = element.value;
      }
      continue;
    }

    data[name] = element.value === "" ? null : element.value;
  }

  return data;
}

async function submitJson(
  action: string,
  method: string,
  payload: unknown,
): Promise<ApiResponse> {
  const isFormData = payload instanceof FormData;
  const response = await fetch(action, {
    method,
    ...(isFormData
      ? { body: payload }
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }),
  });

  let json: ApiResponse = {};
  try {
    json = (await response.json()) as ApiResponse;
  } catch {
    // non-JSON response
  }

  if (!response.ok) {
    const detail = json.error?.details?.[0];
    const suffix = detail?.message
      ? ` (${detail.path?.join(".") ?? "field"}: ${detail.message})`
      : "";
    throw new Error((json.error?.message ?? "Request failed") + suffix);
  }

  return json;
}

export function ApiForm({
  action,
  method = "POST",
  children,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  successMessage = "Saved.",
  redirectTo,
  resetOnSuccess = false,
  className,
  variant = "primary",
  confirmMessage,
  multipart = false,
}: {
  action: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  children: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  successMessage?: string;
  redirectTo?: string;
  resetOnSuccess?: boolean;
  className?: string;
  variant?: "primary" | "secondary" | "danger" | "success";
  confirmMessage?: string;
  /** Send the form as multipart/form-data (needed for file uploads). */
  multipart?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmMessage && !window.confirm(confirmMessage)) return;

    const form = event.currentTarget;
    setPending(true);

    try {
      await submitJson(
        action,
        method,
        multipart ? new FormData(form) : formDataToObject(form),
      );
      toast.push({ title: successMessage, tone: "success" });

      if (resetOnSuccess) form.reset();
      if (redirectTo) {
        router.push(redirectTo);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (error) {
      toast.push({
        title: "Could not save",
        description: (error as Error).message,
        tone: "error",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={cn("space-y-4", className)}>
      {children}
      <button
        type="submit"
        disabled={pending}
        className={buttonClass(variant, "md", "w-full sm:w-auto")}
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}

export function ApiButton({
  action,
  method = "POST",
  body,
  label,
  pendingLabel = "Working…",
  successMessage = "Done.",
  redirectTo,
  confirmMessage,
  variant = "secondary",
  size = "sm",
  className,
}: {
  action: string;
  method?: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  label: string;
  pendingLabel?: string;
  successMessage?: string;
  redirectTo?: string;
  confirmMessage?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md";
  className?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function run() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setPending(true);

    try {
      await submitJson(action, method, body ?? {});
      toast.push({ title: successMessage, tone: "success" });

      if (redirectTo) {
        router.push(redirectTo);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (error) {
      toast.push({
        title: "Action failed",
        description: (error as Error).message,
        tone: "error",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={run}
      disabled={pending}
      className={buttonClass(variant, size, className)}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

export function LogoutButton({
  portal = false,
  className,
}: {
  portal?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push(portal ? "/portal/login" : "/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={pending}
      className={cn(
        "text-xs text-zinc-500 transition hover:text-white disabled:opacity-50",
        className,
      )}
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

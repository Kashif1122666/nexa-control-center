import Link from "next/link";

import { ApiForm } from "@/components/ui/api-form";
import { Field, PageHeader, inputClass } from "@/components/ui/card";
import { TOOL_CATALOG } from "@/lib/agents/permissions";
import { getProviderSummaries } from "@/lib/ai/registry";
import { AGENT_CATEGORIES } from "@/types/domain";

export const dynamic = "force-dynamic";

export default function NewAgentPage() {
  const providers = getProviderSummaries();

  return (
    <div>
      <Link href="/agents" className="text-sm text-blue-400 hover:text-blue-300">
        ← Back to agents
      </Link>

      <PageHeader
        eyebrow="AI Agent Management"
        title="Create an agent"
        description="Define a new specialist agent. It starts in the planned state until you activate it."
      />

      <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
        <ApiForm
          action="/api/agents"
          method="POST"
          submitLabel="Create agent"
          successMessage="Agent created."
          redirectTo="/agents"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Agent ID" hint="Optional. Generated from the name if empty.">
              <input name="id" className={inputClass} placeholder="content-strategist" />
            </Field>
            <Field label="Name">
              <input name="name" required minLength={2} className={inputClass} />
            </Field>
            <Field label="Department">
              <input name="department" required minLength={2} className={inputClass} />
            </Field>
            <Field label="Category">
              <select name="category" className={inputClass} defaultValue="Operations">
                {AGENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Role" className="sm:col-span-2">
              <input name="role" required minLength={2} className={inputClass} />
            </Field>
          </div>

          <Field label="Description">
            <textarea name="description" required minLength={10} rows={3} className={inputClass} />
          </Field>

          <Field label="System instructions">
            <textarea
              name="systemInstructions"
              rows={6}
              className={inputClass}
              placeholder="Operating rules, tone, boundaries and approval requirements."
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Responsibilities" hint="One per line">
              <textarea name="responsibilities" rows={4} className={inputClass} />
            </Field>
            <Field label="Capabilities" hint="One per line">
              <textarea name="capabilities" rows={4} className={inputClass} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Model provider">
              <select name="modelProvider" className={inputClass} defaultValue="">
                <option value="">Not configured</option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}
                    {provider.configured ? "" : " (not configured)"}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Model name" hint="Leave empty to use the provider default.">
              <input name="modelName" className={inputClass} />
            </Field>
            <Field label="Temperature">
              <input
                name="temperature"
                type="number"
                step="0.1"
                min="0"
                max="2"
                defaultValue="0.3"
                className={inputClass}
              />
            </Field>
            <Field label="Maximum retries">
              <input
                name="maxRetries"
                type="number"
                min="0"
                max="10"
                defaultValue="2"
                className={inputClass}
              />
            </Field>
          </div>

          <fieldset className="rounded-lg border border-zinc-800 p-4">
            <legend className="px-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
              Permissions
            </legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Checkbox name="canAccessKnowledge" label="Knowledge access" defaultChecked />
              <Checkbox name="canUseExternalTools" label="External tool access" />
              <Checkbox name="canAccessClientData" label="Client data access" />
              <Checkbox
                name="requiresApprovalForExternalActions"
                label="Approval for external actions"
                defaultChecked
              />
            </div>
          </fieldset>

          <fieldset className="rounded-lg border border-zinc-800 p-4">
            <legend className="px-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
              Tools
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {TOOL_CATALOG.map((tool) => (
                <Checkbox
                  key={tool.id}
                  name="tools"
                  value={tool.id}
                  label={`${tool.label}${tool.kind === "external" ? " (approval only)" : ""}`}
                  defaultChecked={tool.id === "knowledge.search"}
                />
              ))}
            </div>
          </fieldset>
        </ApiForm>
      </div>
    </div>
  );
}

function Checkbox({
  name,
  value,
  label,
  defaultChecked,
}: {
  name: string;
  value?: string;
  label: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-zinc-300">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="size-4 rounded border-zinc-600 bg-zinc-900 accent-blue-600"
      />
      {label}
    </label>
  );
}

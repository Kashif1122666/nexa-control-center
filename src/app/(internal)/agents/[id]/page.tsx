import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";

import { ApiButton, ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  Field,
  PageHeader,
  ProgressBar,
  TableWrap,
  Td,
  Th,
  inputClass,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agentExecutions, agents, projects, tasks } from "@/db/schema";
import { describeAgentProvider } from "@/lib/ai/gateway";
import { getProviderSummaries } from "@/lib/ai/registry";
import { evaluateToolAccess, TOOL_CATALOG } from "@/lib/agents/permissions";
import { formatCurrency, formatDateTime, formatRelative } from "@/lib/format";
import { AGENT_CATEGORIES, TASK_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function AgentProfilePage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [agent] = await db.select().from(agents).where(eq(agents.id, id)).limit(1);
  if (!agent) notFound();

  const [stats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      succeeded: sql<number>`count(*) filter (where ${agentExecutions.status} = 'succeeded')::int`,
      failed: sql<number>`count(*) filter (where ${agentExecutions.status} = 'failed')::int`,
      avgLatency: sql<number>`coalesce(avg(${agentExecutions.latencyMs}), 0)::float`,
      tokens: sql<number>`coalesce(sum(coalesce(${agentExecutions.inputTokens}, 0) + coalesce(${agentExecutions.outputTokens}, 0)), 0)::int`,
      cost: sql<string>`coalesce(sum(${agentExecutions.costUsd}), 0)::text`,
    })
    .from(agentExecutions)
    .where(eq(agentExecutions.agentId, id));

  const executions = await db
    .select()
    .from(agentExecutions)
    .where(eq(agentExecutions.agentId, id))
    .orderBy(desc(agentExecutions.startedAt))
    .limit(12);

  const assignedTasks = await db
    .select({
      task: tasks,
      projectName: projects.name,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(eq(tasks.assignedAgentId, id))
    .orderBy(desc(tasks.updatedAt))
    .limit(12);

  const provider = describeAgentProvider({
    modelProvider: agent.modelProvider,
    modelName: agent.modelName,
    temperature: agent.temperature,
    maxRetries: agent.maxRetries,
  });
  const providers = getProviderSummaries();
  const successRate =
    (stats?.total ?? 0) > 0
      ? Math.round(((stats?.succeeded ?? 0) / (stats?.total ?? 1)) * 100)
      : null;

  return (
    <div>
      <Link href="/agents" className="text-sm text-blue-400 hover:text-blue-300">
        ← Back to agents
      </Link>

      <div className="mt-4">
        <PageHeader
          eyebrow={agent.department}
          title={agent.name}
          description={`${agent.role} — ${agent.description}`}
          actions={
            <>
              <Link href={`/tasks/new?agentId=${agent.id}`} className={buttonClass("primary")}>
                Create task
              </Link>
              {(agent.status === "idle" || agent.status === "working") && (
                <ApiButton
                  action={`/api/agents/${agent.id}/status`}
                  body={{ status: "paused" }}
                  label="Pause"
                  successMessage="Agent paused."
                />
              )}
              {agent.status !== "idle" && agent.status !== "working" && (
                <ApiButton
                  action={`/api/agents/${agent.id}/status`}
                  body={{ status: "idle" }}
                  label={agent.status === "paused" ? "Resume" : "Activate"}
                  variant="success"
                  successMessage="Agent activated."
                />
              )}
              {agent.status !== "inactive" && (
                <ApiButton
                  action={`/api/agents/${agent.id}/status`}
                  body={{ status: "inactive" }}
                  label="Deactivate"
                  variant="danger"
                  confirmMessage="Deactivate this agent? It will not be able to run tasks."
                  successMessage="Agent deactivated."
                />
              )}
            </>
          }
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={agent.status} />
        <Badge tone="neutral">{agent.category}</Badge>
        <Badge tone={provider.configured ? "green" : "amber"}>
          {provider.configured
            ? `${provider.providerLabel} · ${provider.model}`
            : "Model not connected"}
        </Badge>
        <span className="text-xs text-zinc-600">
          Updated {formatRelative(agent.updatedAt)}
        </span>
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Executions" value={String(stats?.total ?? 0)} />
        <Metric
          label="Success rate"
          value={successRate === null ? "—" : `${successRate}%`}
        />
        <Metric
          label="Avg latency"
          value={
            (stats?.total ?? 0) > 0
              ? `${Math.round(stats?.avgLatency ?? 0)} ms`
              : "—"
          }
        />
        <Metric label="Tokens" value={String(stats?.tokens ?? 0)} />
        <Metric label="Estimated AI cost" value={formatCurrency(stats?.cost ?? "0")} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Agent configuration"
              description="Changes are saved to PostgreSQL and apply to the next execution."
            />

            <ApiForm
              action={`/api/agents/${agent.id}`}
              method="PATCH"
              className="mt-5"
              submitLabel="Save configuration"
              successMessage="Agent configuration saved."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name">
                  <input name="name" defaultValue={agent.name} required className={inputClass} />
                </Field>
                <Field label="Department">
                  <input
                    name="department"
                    defaultValue={agent.department}
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label="Category">
                  <select name="category" defaultValue={agent.category} className={inputClass}>
                    {AGENT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Role">
                  <input name="role" defaultValue={agent.role} required className={inputClass} />
                </Field>
              </div>

              <Field label="Description">
                <textarea
                  name="description"
                  defaultValue={agent.description}
                  rows={3}
                  className={inputClass}
                />
              </Field>

              <Field label="System instructions">
                <textarea
                  name="systemInstructions"
                  defaultValue={agent.systemInstructions}
                  rows={7}
                  className={inputClass}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Responsibilities" hint="One per line">
                  <textarea
                    name="responsibilities"
                    defaultValue={agent.responsibilities.join("\n")}
                    rows={5}
                    className={inputClass}
                  />
                </Field>
                <Field label="Capabilities" hint="One per line">
                  <textarea
                    name="capabilities"
                    defaultValue={agent.capabilities.join("\n")}
                    rows={5}
                    className={inputClass}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Model provider">
                  <select
                    name="modelProvider"
                    defaultValue={agent.modelProvider ?? ""}
                    className={inputClass}
                  >
                    <option value="">Not configured</option>
                    {providers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                        {item.configured ? "" : " (missing credentials)"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Model name" hint="Empty uses the provider default.">
                  <input
                    name="modelName"
                    defaultValue={agent.modelName ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Temperature">
                  <input
                    name="temperature"
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    defaultValue={agent.temperature}
                    className={inputClass}
                  />
                </Field>
                <Field label="Maximum retries">
                  <input
                    name="maxRetries"
                    type="number"
                    min="0"
                    max="10"
                    defaultValue={agent.maxRetries}
                    className={inputClass}
                  />
                </Field>
              </div>

              <fieldset className="rounded-lg border border-zinc-800 p-4">
                <legend className="px-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Permissions
                </legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Checkbox
                    name="canAccessKnowledge"
                    label="Knowledge access"
                    defaultChecked={agent.canAccessKnowledge}
                  />
                  <Checkbox
                    name="canUseExternalTools"
                    label="External tool access"
                    defaultChecked={agent.canUseExternalTools}
                  />
                  <Checkbox
                    name="canAccessClientData"
                    label="Client data access"
                    defaultChecked={agent.canAccessClientData}
                  />
                  <Checkbox
                    name="requiresApprovalForExternalActions"
                    label="Approval for external actions"
                    defaultChecked={agent.requiresApprovalForExternalActions}
                  />
                </div>
              </fieldset>

              <fieldset className="rounded-lg border border-zinc-800 p-4">
                <legend className="px-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Granted tools
                </legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {TOOL_CATALOG.map((tool) => (
                    <Checkbox
                      key={tool.id}
                      name="tools"
                      value={tool.id}
                      label={`${tool.label}${tool.kind === "external" ? " (approval only)" : ""}`}
                      defaultChecked={agent.tools.includes(tool.id)}
                    />
                  ))}
                </div>
              </fieldset>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Assigned tasks"
              description="Tasks currently assigned to this agent."
              action={
                <Link
                  href={`/tasks?agentId=${agent.id}`}
                  className={buttonClass("secondary", "sm")}
                >
                  View all
                </Link>
              }
            />
            {assignedTasks.length === 0 ? (
              <p className="mt-5 text-sm text-zinc-500">No tasks assigned yet.</p>
            ) : (
              <div className="mt-5">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Task</Th>
                      <Th>Status</Th>
                      <Th>Project</Th>
                      <Th>Updated</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignedTasks.map(({ task, projectName }) => (
                      <tr key={task.id}>
                        <Td>
                          <Link href={`/tasks/${task.id}`} className="text-zinc-200 hover:text-blue-300">
                            {task.title}
                          </Link>
                        </Td>
                        <Td>
                          <StatusBadge status={task.status} label={TASK_STATUS_LABELS[task.status]} />
                        </Td>
                        <Td className="text-zinc-500">{projectName ?? "—"}</Td>
                        <Td className="text-zinc-500">{formatRelative(task.updatedAt)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Execution history"
              description="Real gateway calls with recorded usage and errors."
            />
            {executions.length === 0 ? (
              <p className="mt-5 text-sm text-zinc-500">No executions recorded yet.</p>
            ) : (
              <div className="mt-5 space-y-3">
                {executions.map((execution) => (
                  <div
                    key={execution.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={execution.status} />
                        <span className="text-xs text-zinc-500">
                          {execution.provider ?? "no provider"} / {execution.model ?? "no model"}
                        </span>
                      </div>
                      <span className="text-xs text-zinc-600">
                        {formatDateTime(execution.startedAt)}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-zinc-500 sm:grid-cols-4">
                      <span>Latency: {execution.latencyMs ?? "—"} ms</span>
                      <span>In: {execution.inputTokens ?? "—"}</span>
                      <span>Out: {execution.outputTokens ?? "—"}</span>
                      <span>Cost: {formatCurrency(execution.costUsd)}</span>
                    </div>
                    {execution.error && (
                      <p className="mt-2 rounded border border-red-500/20 bg-red-500/5 p-2 text-xs text-red-300">
                        {execution.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Model connection" />
            <div className="mt-4 space-y-3 text-sm">
              <Row label="Provider" value={provider.providerLabel ?? "Not configured"} />
              <Row label="Model" value={provider.model ?? "—"} />
              <Row
                label="Status"
                value={provider.configured ? "Credentials available" : "Not connected"}
                tone={provider.configured ? "text-emerald-300" : "text-amber-300"}
              />
              {provider.reason && (
                <p className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
                  {provider.reason}
                </p>
              )}
              <p className="text-xs text-zinc-600">
                API keys are read from server environment variables and are never sent
                to the browser.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Tool permissions" />
            <div className="mt-4 space-y-3">
              {TOOL_CATALOG.map((tool) => {
                const decision = evaluateToolAccess(agent, tool.id);
                return (
                  <div key={tool.id} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-zinc-300">{tool.label}</p>
                      <p className="mt-0.5 text-xs text-zinc-600">{tool.description}</p>
                    </div>
                    <Badge
                      tone={
                        decision.allowed
                          ? "green"
                          : decision.requiresApproval
                            ? "amber"
                            : "neutral"
                      }
                      className="shrink-0"
                    >
                      {decision.allowed ? "Allowed" : decision.requiresApproval ? "Approval" : "Denied"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Capabilities" />
            <div className="mt-4 flex flex-wrap gap-2">
              {agent.capabilities.map((capability) => (
                <span
                  key={capability}
                  className="rounded-md bg-zinc-800/70 px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  {capability}
                </span>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Responsibilities" />
            <ul className="mt-4 space-y-2">
              {agent.responsibilities.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-zinc-400">
                  <span className="text-blue-400">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 text-xl font-semibold">{value}</p>
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-zinc-500">{label}</span>
      <span className={`text-right text-sm ${tone ?? "text-zinc-300"}`}>{value}</span>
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

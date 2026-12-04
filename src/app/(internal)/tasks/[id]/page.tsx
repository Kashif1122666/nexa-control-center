import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";

import { ApiButton, ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  PageHeader,
  inputClass,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import {
  agentExecutions,
  agents,
  approvals,
  clients,
  projects,
  taskEvents,
  tasks,
} from "@/db/schema";
import { listTaskArtifacts } from "@/lib/artifacts/service";
import { formatCurrency, formatDateTime, formatRelative } from "@/lib/format";
import {
  ARTIFACT_KIND_LABELS,
  ARTIFACT_KINDS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function TaskDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [row] = await db
    .select({
      task: tasks,
      agentName: agents.name,
      projectName: projects.name,
      clientName: clients.name,
    })
    .from(tasks)
    .leftJoin(agents, eq(agents.id, tasks.assignedAgentId))
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(clients, eq(clients.id, tasks.clientId))
    .where(eq(tasks.id, id))
    .limit(1);

  if (!row) notFound();
  const { task } = row;

  const [events, executions, pendingApprovals, agentRows, artifacts] = await Promise.all([
    db.select().from(taskEvents).where(eq(taskEvents.taskId, id)).orderBy(asc(taskEvents.createdAt)),
    db
      .select()
      .from(agentExecutions)
      .where(eq(agentExecutions.taskId, id))
      .orderBy(desc(agentExecutions.startedAt)),
    db
      .select()
      .from(approvals)
      .where(and(eq(approvals.taskId, id), eq(approvals.status, "pending"))),
    db.select({ id: agents.id, name: agents.name }).from(agents).orderBy(asc(agents.name)),
    listTaskArtifacts(id),
  ]);

  const output = task.output as
    | {
        text?: string;
        provider?: string;
        model?: string;
        inputTokens?: number | null;
        outputTokens?: number | null;
        costUsd?: number | null;
      }
    | null;

  const canRun = !["running", "completed", "cancelled"].includes(task.status);
  const pendingApproval = pendingApprovals[0] ?? null;

  return (
    <div>
      <Link href="/tasks" className="text-sm text-blue-400 hover:text-blue-300">
        ← Back to tasks
      </Link>

      <div className="mt-4">
        <PageHeader
          eyebrow="Task detail"
          title={task.title}
          description={`Created ${formatRelative(task.createdAt)} · Updated ${formatRelative(task.updatedAt)}`}
          actions={
            <>
              {canRun && (
                <ApiButton
                  action={`/api/tasks/${task.id}/run`}
                  label={task.status === "awaiting_approval" ? "Run after approval" : "Run task"}
                  variant="primary"
                  pendingLabel="Running agent…"
                  successMessage="Task executed."
                />
              )}
              {!["completed", "cancelled"].includes(task.status) && (
                <ApiButton
                  action={`/api/tasks/${task.id}/cancel`}
                  label="Cancel"
                  variant="danger"
                  confirmMessage="Cancel this task?"
                  successMessage="Task cancelled."
                />
              )}
            </>
          }
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={task.status} label={TASK_STATUS_LABELS[task.status]} />
        <Badge tone={task.priority === "urgent" ? "red" : task.priority === "high" ? "amber" : "neutral"}>
          {task.priority} priority
        </Badge>
        {task.requiresApproval && (
          <Badge tone={task.approvalStatus === "approved" ? "green" : "amber"}>
            approval {task.approvalStatus.replaceAll("_", " ")}
          </Badge>
        )}
        {task.retryCount > 0 && <Badge tone="neutral">{task.retryCount} retries</Badge>}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Task brief" />
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-zinc-300">
              {task.description}
            </p>
            <div className="mt-5 grid gap-3 border-t border-zinc-800 pt-4 text-sm sm:grid-cols-2">
              <Meta label="Agent" value={row.agentName ?? "Unassigned"} />
              <Meta label="Project" value={row.projectName ?? "—"} />
              <Meta label="Client" value={row.clientName ?? "—"} />
              <Meta
                label="Due"
                value={task.dueAt ? formatDateTime(task.dueAt) : "—"}
              />
            </div>
          </Card>

          {task.failureReason && (
            <Card className="border-red-500/30">
              <CardHeader title="Failure" description="The last execution did not complete." />
              <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">
                {task.failureReason}
              </p>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Result"
              description="Stored output from the most recent successful execution."
            />
            {output?.text ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge tone="blue">{output.provider}</Badge>
                  <Badge tone="neutral">{output.model}</Badge>
                  <Badge tone="neutral">
                    {output.inputTokens ?? "—"} in / {output.outputTokens ?? "—"} out
                  </Badge>
                  <Badge tone="neutral">{formatCurrency(output.costUsd)}</Badge>
                </div>
                <pre className="mt-4 max-h-[520px] overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-800 bg-[#0b0b0e] p-4 text-sm leading-6 text-zinc-200">
                  {output.text}
                </pre>
              </>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                No result yet. Run the task once an agent and model provider are configured.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Web deliverable"
              description="Generate a real page clients can open — a digital business card or a one-page website. The agent supplies the copy and layout; the server renders escaped HTML."
            />

            {artifacts.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No web deliverable yet. Generate one below from this task.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {artifacts.map((artifact, index) => (
                  <div
                    key={artifact.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-zinc-200">{artifact.title}</p>
                        <Badge tone="blue">{ARTIFACT_KIND_LABELS[artifact.kind]}</Badge>
                        <Badge tone={artifact.status === "published" ? "green" : "neutral"}>
                          {artifact.status}
                        </Badge>
                      </div>
                      <span className="text-xs text-zinc-600">
                        {formatRelative(artifact.createdAt)}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                      <a
                        href={`/api/artifacts/${artifact.id}/preview`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-400 hover:text-blue-300"
                      >
                        Open preview
                      </a>
                      <a
                        href={`/api/artifacts/${artifact.id}/preview?download=1`}
                        className="text-zinc-400 hover:text-zinc-200"
                      >
                        Download HTML
                      </a>
                      {artifact.status === "published" && (
                        <a
                          href={`/s/${artifact.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:text-emerald-300"
                        >
                          Public page
                        </a>
                      )}
                      <ApiButton
                        action={`/api/artifacts/${artifact.id}/status`}
                        body={{
                          status: artifact.status === "published" ? "draft" : "published",
                        }}
                        label={artifact.status === "published" ? "Unpublish" : "Publish"}
                        variant={artifact.status === "published" ? "danger" : "success"}
                        successMessage={
                          artifact.status === "published"
                            ? "Deliverable unpublished."
                            : "Deliverable published."
                        }
                      />
                      {index === 0 && (
                        <iframe
                          title={`Preview of ${artifact.title}`}
                          src={`/api/artifacts/${artifact.id}/preview`}
                          sandbox=""
                          className="mt-1 h-[420px] w-full rounded-lg border border-zinc-800 bg-zinc-950"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <ApiForm
              action="/api/artifacts"
              method="POST"
              className="mt-6 border-t border-zinc-800 pt-5"
              submitLabel="Generate deliverable"
              pendingLabel="Generating page…"
              successMessage="Web deliverable generated."
            >
              <input type="hidden" name="taskId" value={task.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Deliverable type">
                  <select name="kind" className={inputClass} defaultValue="business_card">
                    {ARTIFACT_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {ARTIFACT_KIND_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Title">
                  <input name="title" defaultValue={task.title} className={inputClass} />
                </Field>
              </div>
              <Field
                label="Brief"
                hint="Brand, services, colours, contact details. The assigned agent writes the copy."
              >
                <textarea
                  name="brief"
                  defaultValue={task.description}
                  rows={6}
                  className={inputClass}
                />
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Execution history"
              description="Every gateway call, including failures."
            />
            {executions.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No executions yet.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {executions.map((execution) => (
                  <div
                    key={execution.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={execution.status} />
                        <span className="text-xs text-zinc-500">
                          {execution.provider ?? "—"} / {execution.model ?? "—"}
                        </span>
                      </div>
                      <span className="text-xs text-zinc-600">
                        {formatDateTime(execution.startedAt)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-zinc-600">
                      <span>{execution.latencyMs ?? "—"} ms</span>
                      <span>{execution.inputTokens ?? "—"} in</span>
                      <span>{execution.outputTokens ?? "—"} out</span>
                      <span>{formatCurrency(execution.costUsd)}</span>
                    </div>
                    {execution.error && (
                      <p className="mt-2 text-xs text-red-300">{execution.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Activity" />
            <ol className="mt-4 space-y-3">
              {events.map((event) => (
                <li key={event.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500" />
                  <div>
                    <p className="text-zinc-300">{event.message}</p>
                    <p className="mt-0.5 text-xs text-zinc-600">
                      {event.type} · {formatDateTime(event.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
              {events.length === 0 && (
                <li className="text-sm text-zinc-500">No activity recorded.</li>
              )}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          {task.requiresApproval && (
            <Card className={pendingApproval ? "border-amber-500/30" : undefined}>
              <CardHeader
                title="Human approval"
                description="Approval-required tasks cannot call a model until a decision is recorded."
              />
              <p className="mt-3 text-sm text-zinc-400">
                Status:{" "}
                <span className="text-zinc-200">
                  {task.approvalStatus.replaceAll("_", " ")}
                </span>
              </p>
              {pendingApproval ? (
                <ApiForm
                  action={`/api/tasks/${task.id}/approval`}
                  method="POST"
                  className="mt-4"
                  submitLabel="Record decision"
                  successMessage="Approval decision recorded."
                >
                  <Field label="Decision">
                    <select name="decision" className={inputClass} defaultValue="approve">
                      <option value="approve">Approve execution</option>
                      <option value="reject">Reject</option>
                    </select>
                  </Field>
                  <Field label="Note" hint="Optional feedback recorded in the audit log.">
                    <textarea name="note" rows={3} className={inputClass} />
                  </Field>
                </ApiForm>
              ) : (
                <p className="mt-3 text-xs text-zinc-500">
                  No pending approval. Run the task to request one, or reset approval by
                  saving the task with approval required.
                </p>
              )}
            </Card>
          )}

          <Card>
            <CardHeader title="Edit task" description="Changes are validated server-side." />
            <ApiForm
              action={`/api/tasks/${task.id}`}
              method="PATCH"
              className="mt-4"
              submitLabel="Save task"
              successMessage="Task updated."
            >
              <Field label="Title">
                <input name="title" defaultValue={task.title} className={inputClass} />
              </Field>
              <Field label="Description">
                <textarea
                  name="description"
                  defaultValue={task.description}
                  rows={5}
                  className={inputClass}
                />
              </Field>
              <Field label="Assigned agent">
                <select
                  name="assignedAgentId"
                  defaultValue={task.assignedAgentId ?? ""}
                  className={inputClass}
                >
                  <option value="">Unassigned</option>
                  {agentRows.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Priority">
                  <select name="priority" defaultValue={task.priority} className={inputClass}>
                    {TASK_PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {priority}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Status">
                  <select name="status" defaultValue={task.status} className={inputClass}>
                    {TASK_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {TASK_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Due date">
                <input
                  name="dueAt"
                  type="datetime-local"
                  defaultValue={toLocalInput(task.dueAt)}
                  className={inputClass}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  name="requiresApproval"
                  defaultChecked={task.requiresApproval}
                  className="size-4 rounded border-zinc-600 bg-zinc-900 accent-blue-600"
                />
                Requires human approval
              </label>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader title="Metadata" />
            <div className="mt-4 space-y-2 text-sm">
              <Meta label="Task ID" value={task.id} mono />
              <Meta label="Created" value={formatDateTime(task.createdAt)} />
              <Meta label="Updated" value={formatDateTime(task.updatedAt)} />
              <Meta label="Retries" value={String(task.retryCount)} />
            </div>
          </Card>
        </div>
      </div>

      {output?.text === undefined && executions.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="This task has not run yet"
            description="Configure a provider on the agent profile, then run the task. If no credentials are present the gateway will fail safely and record the reason."
          />
        </div>
      )}
    </div>
  );
}

function Meta({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-zinc-500">{label}</span>
      <span className={`text-right text-sm text-zinc-300 ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function toLocalInput(date: Date | null): string {
  if (!date) return "";
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

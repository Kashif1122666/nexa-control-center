import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { ArtifactList } from "@/components/artifacts/artifact-list";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import {
  agents,
  clients,
  deliverables,
  milestones,
  projectAgents,
  projectUpdates,
  projects,
  tasks,
} from "@/db/schema";
import { formatCurrency, formatDate, formatRelative } from "@/lib/format";
import { listProjectArtifacts } from "@/lib/artifacts/service";
import { computeProjectProgress, nextMilestone } from "@/lib/projects/progress";
import {
  ARTIFACT_KIND_LABELS,
  ARTIFACT_KINDS,
  INTERNAL_MILESTONE_STATUSES,
  MILESTONE_LABELS,
  PROJECT_PAYMENT_STATUSES,
  PROJECT_PAYMENT_STATUS_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ProjectDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [row] = await db
    .select({ project: projects, clientName: clients.name, clientId: clients.id })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .where(eq(projects.id, id))
    .limit(1);

  if (!row) notFound();
  const { project, clientName, clientId } = row;

  const milestoneRows = await db
    .select()
    .from(milestones)
    .where(eq(milestones.projectId, id))
    .orderBy(asc(milestones.position));

  const deliverableRows = await db
    .select({
      id: deliverables.id,
      title: deliverables.title,
      description: deliverables.description,
      fileUrl: deliverables.fileUrl,
      fileName: deliverables.fileName,
      fileSize: deliverables.fileSize,
      status: deliverables.status,
      clientVisible: deliverables.clientVisible,
      createdAt: deliverables.createdAt,
    })
    .from(deliverables)
    .where(eq(deliverables.projectId, id))
    .orderBy(desc(deliverables.createdAt));

  const artifactRows = await listProjectArtifacts(id);

  const updateRows = await db
    .select()
    .from(projectUpdates)
    .where(eq(projectUpdates.projectId, id))
    .orderBy(desc(projectUpdates.createdAt));

  const assignedAgents = await db
    .select({ id: agents.id, name: agents.name, department: agents.department })
    .from(projectAgents)
    .innerJoin(agents, eq(agents.id, projectAgents.agentId))
    .where(eq(projectAgents.projectId, id));

  const projectTasks = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      assignedAgentId: tasks.assignedAgentId,
    })
    .from(tasks)
    .where(eq(tasks.projectId, id))
    .orderBy(desc(tasks.updatedAt))
    .limit(20);

  const progress = computeProjectProgress(milestoneRows);
  const next = nextMilestone(milestoneRows);

  return (
    <div>
      <PageHeader
        eyebrow="Project"
        title={project.name}
        description={project.description}
        actions={
          <>
            <Link href="/projects" className={buttonClass("secondary")}>
              All projects
            </Link>
            <Link href={`/clients/${clientId}`} className={buttonClass("secondary")}>
              Client
            </Link>
            <Link
              href="/finance"
              className={buttonClass("secondary")}
            >
              Finance
            </Link>
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <StatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
        <StatusBadge
          status={project.paymentStatus}
          label={PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}
        />
        <span>· {clientName ?? "Unknown client"}</span>
        <span>· {project.serviceType}</span>
        <span>· Budget {formatCurrency(project.budget)}</span>
        <span>· Due {formatDate(project.dueDate)}</span>
        {next && <Badge tone="amber">Next: {next.title}</Badge>}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Milestones"
              description="Progress is calculated from these statuses. When work is delivered, set a milestone to Awaiting approval: the client approves or rejects it."
            />
            <div className="mt-4">
              <ProgressBar
                value={progress}
                label={`${milestoneRows.filter((m) => m.status === "completed" || m.status === "approved").length}/${milestoneRows.length} complete`}
              />
            </div>

            {milestoneRows.length === 0 ? (
              <p className="mt-5 text-sm text-zinc-500">
                No milestones yet. Add the first one below.
              </p>
            ) : (
              <ol className="mt-5 space-y-3">
                {milestoneRows.map((milestone) => (
                  <li
                    key={milestone.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-zinc-200">
                          {milestone.position}. {milestone.title}
                        </p>
                        {milestone.description && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {milestone.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-zinc-600">
                          Due {formatDate(milestone.dueDate)}
                          {milestone.clientVisible ? " · client visible" : " · internal only"}
                        </p>
                      </div>
                      <StatusBadge
                        status={milestone.status}
                        label={MILESTONE_LABELS[milestone.status]}
                      />
                    </div>
                    {["approved", "completed"].includes(milestone.status) ? (
                      <p className="mt-3 text-xs text-emerald-300/80">
                        Approved by the client. This milestone can no longer be changed by the
                        team.
                      </p>
                    ) : (
                      <ApiForm
                        action={`/api/milestones/${milestone.id}`}
                        method="PATCH"
                        submitLabel="Update status"
                        successMessage="Milestone updated."
                        variant="secondary"
                        className="mt-3 flex flex-wrap items-end gap-2 space-y-0"
                      >
                        <div className="w-44">
                          <select
                            name="status"
                            defaultValue={
                              INTERNAL_MILESTONE_STATUSES.includes(
                                milestone.status as (typeof INTERNAL_MILESTONE_STATUSES)[number],
                              )
                                ? milestone.status
                                : "in_progress"
                            }
                            className={inputClass}
                          >
                            {INTERNAL_MILESTONE_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {MILESTONE_LABELS[status]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </ApiForm>
                    )}
                  </li>
                ))}
              </ol>
            )}

            <div className="mt-6 border-t border-zinc-800 pt-5">
              <p className="text-sm font-medium text-zinc-300">Add a milestone</p>
              <ApiForm
                action="/api/milestones"
                submitLabel="Add milestone"
                successMessage="Milestone added."
                resetOnSuccess
                variant="secondary"
                className="mt-3"
              >
                <input type="hidden" name="projectId" value={project.id} />
                <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <Field label="Title">
                    <input name="title" required minLength={2} className={inputClass} />
                  </Field>
                  <Field label="Position">
                    <input
                      name="position"
                      type="number"
                      min="0"
                      defaultValue={milestoneRows.length + 1}
                      className={inputClass}
                    />
                  </Field>
                </div>
                <Field label="Description">
                  <input name="description" className={inputClass} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Due date">
                    <input name="dueDate" type="date" className={inputClass} />
                  </Field>
                  <Field label="Client visible">
                    <select name="clientVisible" className={inputClass} defaultValue="true">
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </Field>
                </div>
              </ApiForm>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Project updates"
              description="Visible updates appear in the client portal."
            />
            <ApiForm
              action={`/api/projects/${project.id}/updates`}
              submitLabel="Post update"
              successMessage="Update posted."
              resetOnSuccess
              variant="secondary"
              className="mt-4"
            >
              <Field label="Title">
                <input name="title" required minLength={3} className={inputClass} />
              </Field>
              <Field label="Body">
                <textarea name="body" required minLength={5} rows={3} className={inputClass} />
              </Field>
              <Field label="Client visible">
                <select name="clientVisible" className={inputClass} defaultValue="true">
                  <option value="true">Yes</option>
                  <option value="false">No (internal note)</option>
                </select>
              </Field>
            </ApiForm>

            {updateRows.length > 0 && (
              <ul className="mt-5 space-y-3 border-t border-zinc-800 pt-4">
                {updateRows.map((update) => (
                  <li key={update.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-zinc-200">{update.title}</p>
                      <Badge tone={update.clientVisible ? "green" : "neutral"}>
                        {update.clientVisible ? "client visible" : "internal"}
                      </Badge>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-400">
                      {update.body}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600">
                      {formatRelative(update.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Web pages"
              description="Generated digital business cards and websites. Drafts are internal; publish to expose an unguessable /s/ link clients can open."
            />

            <ApiForm
              action="/api/artifacts"
              submitLabel="Generate page"
              pendingLabel="Generating page…"
              successMessage="Web page generated."
              resetOnSuccess
              variant="secondary"
              className="mt-4"
            >
              <input type="hidden" name="projectId" value={project.id} />
              {project.clientId && (
                <input type="hidden" name="clientId" value={project.clientId} />
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Type">
                  <select name="kind" className={inputClass} defaultValue="business_card">
                    {ARTIFACT_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {ARTIFACT_KIND_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Title">
                  <input
                    name="title"
                    required
                    minLength={2}
                    defaultValue={`${project.name} page`}
                    className={inputClass}
                  />
                </Field>
              </div>
              <Field
                label="Brief"
                hint="Brand, services, colours and contact details. The agent writes the copy; the server renders escaped HTML."
              >
                <textarea
                  name="brief"
                  required
                  minLength={10}
                  rows={4}
                  defaultValue={project.description ?? ""}
                  className={inputClass}
                />
              </Field>
            </ApiForm>

            <ArtifactList
              artifacts={artifactRows}
              previewFirst
              emptyMessage="No web pages for this project yet. Generate one above."
            />
          </Card>

          <Card>
            <CardHeader
              title="Deliverables"
              description="Upload the finished work. Clients can download it from their portal."
            />
            <ApiForm
              action="/api/deliverables"
              submitLabel="Add deliverable"
              successMessage="Deliverable added."
              resetOnSuccess
              variant="secondary"
              multipart
              className="mt-4"
            >
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="clientVisible" value="true" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title">
                  <input name="title" required minLength={2} className={inputClass} />
                </Field>
                <Field label="Status">
                  <select name="status" className={inputClass} defaultValue="delivered">
                    <option value="draft">Draft</option>
                    <option value="review">In review</option>
                    <option value="approved">Approved</option>
                    <option value="delivered">Delivered</option>
                  </select>
                </Field>
              </div>
              <Field label="Description">
                <input name="description" className={inputClass} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Milestone (optional)">
                  <select name="milestoneId" className={inputClass} defaultValue="">
                    <option value="">No milestone</option>
                    {milestoneRows.map((milestone) => (
                      <option key={milestone.id} value={milestone.id}>
                        {milestone.position}. {milestone.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="File" hint="Up to 10 MB.">
                  <input
                    name="file"
                    type="file"
                    className="block w-full text-sm text-zinc-400 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-sm file:text-zinc-200 hover:file:bg-zinc-700"
                  />
                </Field>
              </div>
              <Field label="Or link to a file" hint="Optional if you uploaded a file above.">
                <input name="fileUrl" type="url" className={inputClass} placeholder="https://…" />
              </Field>
            </ApiForm>

            {deliverableRows.length > 0 && (
              <ul className="mt-5 space-y-2 border-t border-zinc-800 pt-4">
                {deliverableRows.map((deliverable) => (
                  <li
                    key={deliverable.id}
                    className="flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="text-zinc-300">{deliverable.title}</p>
                      <p className="text-xs text-zinc-600">
                        {deliverable.fileName ?? deliverable.fileUrl ?? "No file"} ·{" "}
                        {formatRelative(deliverable.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {(deliverable.fileName || deliverable.fileUrl) && (
                        <a
                          href={`/api/deliverables/${deliverable.id}/download`}
                          className="text-xs text-blue-400 hover:text-blue-300"
                        >
                          Download
                        </a>
                      )}
                      <Badge tone="blue">{deliverable.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Project settings" />
            <ApiForm
              action={`/api/projects/${project.id}`}
              method="PATCH"
              submitLabel="Save changes"
              successMessage="Project updated."
              variant="secondary"
              className="mt-4"
            >
              <Field label="Status">
                <select name="status" className={inputClass} defaultValue={project.status}>
                  {PROJECT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PROJECT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Payment" hint="Simple paid / not paid. No partial payments.">
                <select
                  name="paymentStatus"
                  className={inputClass}
                  defaultValue={project.paymentStatus}
                >
                  {PROJECT_PAYMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PROJECT_PAYMENT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Due date">
                <input
                  name="dueDate"
                  type="date"
                  className={inputClass}
                  defaultValue={project.dueDate?.toISOString().slice(0, 10) ?? ""}
                />
              </Field>
              <Field label="Budget (USD)">
                <input
                  name="budget"
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass}
                  defaultValue={project.budget ?? ""}
                />
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Assigned agents"
              description="Agents linked to this project."
            />
            {assignedAgents.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No agents assigned.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {assignedAgents.map((agent) => (
                  <li key={agent.id} className="flex items-center justify-between text-sm">
                    <Link
                      href={`/agents/${agent.id}`}
                      className="text-zinc-300 hover:text-blue-300"
                    >
                      {agent.name}
                    </Link>
                    <span className="text-xs text-zinc-600">{agent.department}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Tasks" description="Agent work attached to this project." />
            {projectTasks.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No tasks"
                  description="Create a task and attach it to this project."
                  action={
                    <Link href="/tasks/new" className={buttonClass("secondary", "sm")}>
                      New task
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {projectTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      href={`/tasks/${task.id}`}
                      className="truncate text-zinc-300 hover:text-blue-300"
                    >
                      {task.title}
                    </Link>
                    <StatusBadge
                      status={task.status}
                      label={TASK_STATUS_LABELS[task.status]}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

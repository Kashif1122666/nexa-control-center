import Link from "next/link";
import { asc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { Field, PageHeader, inputClass } from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agents, clients, projects } from "@/db/schema";
import { TASK_PRIORITIES } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ agentId?: string }> };

export default async function NewTaskPage({ searchParams }: Props) {
  const params = await searchParams;
  const db = await getDb();

  const [agentRows, projectRows, clientRows] = await Promise.all([
    db
      .select({ id: agents.id, name: agents.name, status: agents.status })
      .from(agents)
      .orderBy(asc(agents.name)),
    db
      .select({ id: projects.id, name: projects.name, clientId: projects.clientId })
      .from(projects)
      .orderBy(asc(projects.name)),
    db.select({ id: clients.id, name: clients.name }).from(clients).orderBy(asc(clients.name)),
  ]);

  const selectedAgent = agentRows.find((agent) => agent.id === params.agentId);

  return (
    <div>
      <Link href="/tasks" className="text-sm text-blue-400 hover:text-blue-300">
        ← Back to tasks
      </Link>

      <PageHeader
        eyebrow="Agent operations"
        title="Create a task"
        description="Tasks are the only way agents receive work. Execution goes through the AI Gateway and records real usage."
      />

      <div className="mt-6 max-w-3xl rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
        {agentRows.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Create an agent before creating tasks.{" "}
            <Link href="/agents/new" className="text-blue-400">
              Create an agent
            </Link>
          </p>
        ) : (
          <ApiForm
            action="/api/tasks"
            method="POST"
            submitLabel="Create task"
            successMessage="Task created."
            redirectTo="/tasks"
          >
            <Field label="Title">
              <input name="title" required minLength={3} className={inputClass} />
            </Field>

            <Field label="Description" hint="The agent receives this as the task input.">
              <textarea name="description" required minLength={5} rows={6} className={inputClass} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Assigned agent">
                <select
                  name="assignedAgentId"
                  defaultValue={params.agentId ?? ""}
                  className={inputClass}
                >
                  <option value="">Unassigned</option>
                  {agentRows.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name} ({agent.status})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Priority">
                <select name="priority" defaultValue="medium" className={inputClass}>
                  {TASK_PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Project">
                <select name="projectId" className={inputClass} defaultValue="">
                  <option value="">No project</option>
                  {projectRows.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Client" hint="Inferred from the project when omitted.">
                <select name="clientId" className={inputClass} defaultValue="">
                  <option value="">No client</option>
                  {clientRows.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select
                  name="status"
                  defaultValue={selectedAgent ? "assigned" : "backlog"}
                  className={inputClass}
                >
                  <option value="backlog">Backlog</option>
                  <option value="pending">Pending</option>
                  <option value="assigned">Assigned</option>
                </select>
              </Field>
              <Field label="Due date">
                <input name="dueAt" type="datetime-local" className={inputClass} />
              </Field>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-zinc-800 p-4 text-sm text-zinc-300">
              <input
                type="checkbox"
                name="requiresApproval"
                className="mt-0.5 size-4 rounded border-zinc-600 bg-zinc-900 accent-blue-600"
              />
              <span>
                Require human approval before execution
                <span className="mt-1 block text-xs text-zinc-600">
                  The first run creates an approval request instead of calling a model.
                </span>
              </span>
            </label>

            {selectedAgent && (
              <p className="text-xs text-zinc-500">
                Prefilled agent: <span className="text-zinc-300">{selectedAgent.name}</span>
              </p>
            )}
          </ApiForm>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";

import { ApiForm } from "@/components/ui/api-form";
import { buttonClass } from "@/components/ui/button";
import { Card, Field, inputClass, PageHeader } from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agents, clients } from "@/db/schema";
import { serviceTypes } from "@/lib/projects/progress";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const db = await getDb();
  const clientRows = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);
  const agentRows = await db
    .select({ id: agents.id, name: agents.name, department: agents.department })
    .from(agents)
    .orderBy(agents.name);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Business"
        title="New project"
        description="A milestone template is created automatically from the service type so progress starts from a real plan."
        actions={
          <Link href="/projects" className={buttonClass("secondary")}>
            Back to projects
          </Link>
        }
      />

      <Card className="mt-6">
        {clientRows.length === 0 ? (
          <p className="text-sm text-zinc-400">
            Add a client first.{" "}
            <Link href="/clients" className="text-blue-400 hover:text-blue-300">
              Go to clients
            </Link>
          </p>
        ) : (
          <ApiForm
            action="/api/projects"
            submitLabel="Create project"
            successMessage="Project created."
            redirectTo="/projects"
          >
            <Field label="Client">
              <select name="clientId" required className={inputClass}>
                <option value="">Select a client…</option>
                {clientRows.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project name">
                <input name="name" required minLength={3} className={inputClass} />
              </Field>
              <Field label="Service type" hint="Determines the milestone template.">
                <select name="serviceType" required className={inputClass} defaultValue="Website Development">
                  {serviceTypes.map((service) => (
                    <option key={service} value={service}>
                      {service}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Description">
              <textarea
                name="description"
                required
                minLength={10}
                rows={4}
                className={inputClass}
              />
            </Field>
            <Field label="Requirements">
              <textarea name="requirements" rows={3} className={inputClass} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status">
                <select name="status" className={inputClass} defaultValue="planning">
                  {PROJECT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PROJECT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Budget (USD)">
                <input
                  name="budget"
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass}
                />
              </Field>
              <Field label="Start date">
                <input name="startDate" type="date" className={inputClass} />
              </Field>
              <Field label="Due date">
                <input name="dueDate" type="date" className={inputClass} />
              </Field>
            </div>
            <Field label="Assigned agents" hint="Select the agents that may work on this project.">
              <select name="agentIds" multiple className={`${inputClass} h-40`}>
                {agentRows.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} — {agent.department}
                  </option>
                ))}
              </select>
            </Field>
          </ApiForm>
        )}
      </Card>
    </div>
  );
}

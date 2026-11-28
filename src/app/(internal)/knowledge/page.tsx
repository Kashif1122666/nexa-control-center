import Link from "next/link";
import { asc, sql } from "drizzle-orm";

import { ApiButton, ApiForm } from "@/components/ui/api-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agents, clients, knowledgeDocuments, projects } from "@/db/schema";
import { formatRelative } from "@/lib/format";
import { searchKnowledge } from "@/lib/knowledge/service";
import { KNOWLEDGE_SCOPES, type KnowledgeScope } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ q?: string; scope?: string }> };

const SCOPE_HINTS: Record<KnowledgeScope, string> = {
  company: "Available to every internal agent.",
  department: "Available to agents in the selected department.",
  agent: "Available only to the selected agent.",
  client: "Only agents with client-data access, for this client.",
  project: "Available to tasks on this project.",
};

export default async function KnowledgePage({ searchParams }: Props) {
  const params = await searchParams;
  const scope = (params.scope as KnowledgeScope | "all" | undefined) ?? "all";
  const db = await getDb();

  const documents = await searchKnowledge({
    query: params.q,
    scope: scope === "all" ? "all" : scope,
  });

  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      company: sql<number>`count(*) filter (where ${knowledgeDocuments.scope} = 'company')::int`,
      scoped: sql<number>`count(*) filter (where ${knowledgeDocuments.scope} <> 'company')::int`,
    })
    .from(knowledgeDocuments);

  const agentRows = await db
    .select({ id: agents.id, name: agents.name, department: agents.department })
    .from(agents)
    .orderBy(asc(agents.name));

  const clientRows = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(asc(clients.name));

  const projectRows = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .orderBy(asc(projects.name));

  const departments = Array.from(new Set(agentRows.map((agent) => agent.department))).sort();

  return (
    <div>
      <PageHeader
        eyebrow="Company"
        title="Knowledge"
        description="Documents that agents can retrieve during execution. Scope controls who can see each document; the execution service enforces the same rules."
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label="Documents" value={counts?.total ?? 0} />
        <Metric label="Company-wide" value={counts?.company ?? 0} />
        <Metric label="Scoped" value={counts?.scoped ?? 0} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Documents"
            description="Search title, content, category and tags."
          />

          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              <FilterLink label="All" href="/knowledge" active={scope === "all"} />
              {KNOWLEDGE_SCOPES.map((value) => (
                <FilterLink
                  key={value}
                  label={value}
                  href={`/knowledge?scope=${value}`}
                  active={scope === value}
                />
              ))}
            </div>
            <form action="/knowledge" className="flex gap-2">
              {scope !== "all" && <input type="hidden" name="scope" value={scope} />}
              <input
                type="search"
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Search knowledge…"
                className={inputClass}
              />
              <button type="submit" className={buttonClass("secondary", "sm")}>
                Search
              </button>
            </form>
          </div>

          <div className="mt-5 space-y-3">
            {documents.length === 0 ? (
              <EmptyState
                title="No documents found"
                description="Add company knowledge so agents can use verified context instead of guessing."
              />
            ) : (
              documents.map((document) => (
                <article
                  key={document.id}
                  className="rounded-xl border border-zinc-800 bg-[#0d0d10] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-medium text-zinc-100">{document.title}</h3>
                      <p className="mt-0.5 text-xs text-zinc-600">
                        {document.category} · updated {formatRelative(document.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="blue">{document.scope}</Badge>
                      <ApiButton
                        action={`/api/knowledge/${document.id}`}
                        method="DELETE"
                        label="Delete"
                        variant="danger"
                        confirmMessage="Delete this knowledge document?"
                        successMessage="Document deleted."
                      />
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm text-zinc-400">
                    {document.content}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                    {document.department && <span>Department: {document.department}</span>}
                    {document.agentId && <span>Agent: {document.agentId}</span>}
                    {document.tags.length > 0 &&
                      document.tags.map((tag) => (
                        <span key={tag} className="rounded bg-zinc-800 px-1.5 py-0.5">
                          {tag}
                        </span>
                      ))}
                  </div>
                </article>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Add a document"
            description="Scope decides which agents can retrieve it."
          />
          <ApiForm
            action="/api/knowledge"
            submitLabel="Save document"
            successMessage="Document saved."
            resetOnSuccess
            className="mt-4"
          >
            <Field label="Title">
              <input name="title" required minLength={3} className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <input
                  name="category"
                  required
                  minLength={2}
                  className={inputClass}
                  placeholder="Process, Brand, Technical…"
                />
              </Field>
              <Field label="Scope">
                <select name="scope" className={inputClass} defaultValue="company">
                  {KNOWLEDGE_SCOPES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-xs text-zinc-500">
              Company: everyone · Department: one team · Agent: one agent · Client/project:
              scoped data. Fill the matching field below; the server rejects a scope without
              its target.
            </p>
            <Field label="Department (for department scope)">
              <select name="department" className={inputClass} defaultValue="">
                <option value="">No department</option>
                {departments.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Agent (for agent scope)">
              <select name="agentId" className={inputClass} defaultValue="">
                <option value="">No agent</option>
                {agentRows.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Client (for client scope)">
              <select name="clientId" className={inputClass} defaultValue="">
                <option value="">No client</option>
                {clientRows.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project (for project scope)">
              <select name="projectId" className={inputClass} defaultValue="">
                <option value="">No project</option>
                {projectRows.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Content" hint={SCOPE_HINTS[scope === "all" ? "company" : scope]}>
              <textarea
                name="content"
                required
                minLength={10}
                rows={8}
                className={inputClass}
                placeholder="Verified information agents may rely on…"
              />
            </Field>
            <Field label="Tags" hint="Comma separated.">
              <input name="tags" className={inputClass} placeholder="brand, tone" />
            </Field>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}

function FilterLink({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-1.5 text-xs capitalize transition ${
        active
          ? "bg-blue-600 text-white"
          : "border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white"
      }`}
    >
      {label}
    </Link>
  );
}

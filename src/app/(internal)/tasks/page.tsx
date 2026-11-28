import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";

import { ApiButton } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  EmptyState,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agents, clients, projects, tasks } from "@/db/schema";
import { formatDate, formatRelative } from "@/lib/format";
import {
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type TaskStatus,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ status?: string; agentId?: string; q?: string }>;
};

export default async function TasksPage({ searchParams }: Props) {
  const params = await searchParams;
  const db = await getDb();

  const conditions = [];
  if (params.status && params.status !== "all") {
    conditions.push(eq(tasks.status, params.status as TaskStatus));
  }
  if (params.agentId) conditions.push(eq(tasks.assignedAgentId, params.agentId));
  if (params.q?.trim()) {
    conditions.push(
      or(
        ilike(tasks.title, `%${params.q.trim()}%`),
        ilike(tasks.description, `%${params.q.trim()}%`),
      ),
    );
  }

  const rows = await db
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
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(tasks.updatedAt))
    .limit(100);

  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${tasks.status} in ('pending', 'assigned', 'running'))::int`,
      awaiting: sql<number>`count(*) filter (where ${tasks.status} = 'awaiting_approval')::int`,
      failed: sql<number>`count(*) filter (where ${tasks.status} = 'failed')::int`,
    })
    .from(tasks);

  const activeFilter = params.status ?? "all";

  return (
    <div>
      <PageHeader
        eyebrow="Agent operations"
        title="Tasks"
        description="Create, assign and execute work through the centralized agent execution service. Every run is recorded."
        actions={
          <Link href="/tasks/new" className={buttonClass("primary")}>
            + New task
          </Link>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total tasks" value={counts?.total ?? 0} />
        <Metric label="Active" value={counts?.active ?? 0} />
        <Metric label="Awaiting approval" value={counts?.awaiting ?? 0} />
        <Metric label="Failed" value={counts?.failed ?? 0} />
      </section>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <FilterLink label="All" href="/tasks" active={activeFilter === "all"} />
          {TASK_STATUSES.map((status) => (
            <FilterLink
              key={status}
              label={TASK_STATUS_LABELS[status]}
              href={`/tasks?status=${status}`}
              active={activeFilter === status}
            />
          ))}
        </div>

        <form action="/tasks" className="flex gap-2">
          {params.agentId && <input type="hidden" name="agentId" value={params.agentId} />}
          <input
            type="search"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search tasks…"
            className="w-full rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-sm text-white outline-none focus:border-blue-500 lg:w-64"
          />
          <button type="submit" className={buttonClass("secondary", "sm")}>
            Search
          </button>
        </form>
      </div>

      {params.agentId && (
        <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
          Filtered by agent <Badge tone="blue">{params.agentId}</Badge>
          <Link href="/tasks" className="text-blue-400 hover:text-blue-300">
            Clear
          </Link>
        </div>
      )}

      <div className="mt-5">
        {rows.length === 0 ? (
          <EmptyState
            title="No tasks found"
            description="Create a task and assign it to an agent to start using the execution engine."
            action={
              <Link href="/tasks/new" className={buttonClass("primary")}>
                Create a task
              </Link>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Task</Th>
                <Th>Agent</Th>
                <Th>Project / client</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>Due</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ task, agentName, projectName, clientName }) => (
                <tr key={task.id} className="align-top">
                  <Td>
                    <Link
                      href={`/tasks/${task.id}`}
                      className="font-medium text-zinc-200 hover:text-blue-300"
                    >
                      {task.title}
                    </Link>
                    <p className="mt-1 text-xs text-zinc-600">
                      Updated {formatRelative(task.updatedAt)}
                      {task.requiresApproval ? " · approval required" : ""}
                    </p>
                  </Td>
                  <Td className="text-zinc-400">{agentName ?? "Unassigned"}</Td>
                  <Td className="text-zinc-500">
                    {projectName ?? "—"}
                    {clientName && <p className="text-xs text-zinc-600">{clientName}</p>}
                  </Td>
                  <Td>
                    <Badge
                      tone={
                        task.priority === "urgent"
                          ? "red"
                          : task.priority === "high"
                            ? "amber"
                            : "neutral"
                      }
                    >
                      {task.priority}
                    </Badge>
                  </Td>
                  <Td>
                    <StatusBadge
                      status={task.status}
                      label={TASK_STATUS_LABELS[task.status]}
                    />
                  </Td>
                  <Td className="text-zinc-500">{formatDate(task.dueAt)}</Td>
                  <Td>
                    <div className="flex justify-end gap-2">
                      {task.status === "awaiting_approval" && (
                        <ApiButton
                          action={`/api/tasks/${task.id}/approval`}
                          body={{ decision: "approve" }}
                          label="Approve"
                          variant="success"
                          successMessage="Task approved."
                        />
                      )}
                      {!["running", "completed", "cancelled", "awaiting_approval"].includes(
                        task.status,
                      ) && (
                        <ApiButton
                          action={`/api/tasks/${task.id}/run`}
                          label="Run"
                          variant="primary"
                          pendingLabel="Running…"
                          successMessage="Task executed."
                        />
                      )}
                      <Link
                        href={`/tasks/${task.id}`}
                        className={buttonClass("secondary", "sm")}
                      >
                        Open
                      </Link>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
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
      className={`rounded-lg px-3 py-1.5 text-xs transition ${
        active
          ? "bg-blue-600 text-white"
          : "border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white"
      }`}
    >
      {label}
    </Link>
  );
}

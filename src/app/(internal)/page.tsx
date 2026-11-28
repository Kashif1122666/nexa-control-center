import Link from "next/link";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { requireInternalUser } from "@/lib/auth/guards";
import { getDashboardData } from "@/lib/dashboard";
import { formatCurrency, formatRelative } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireInternalUser();
  const data = await getDashboardData(user.id);

  const executionSuccessRate =
    data.executions.total > 0
      ? Math.round((data.executions.succeeded / data.executions.total) * 100)
      : null;

  const workflowSuccessRate =
    data.workflows.succeeded + data.workflows.failed > 0
      ? Math.round(
          (data.workflows.succeeded /
            (data.workflows.succeeded + data.workflows.failed)) *
            100,
        )
      : null;

  const configuredProviders = data.providers.filter((provider) => provider.configured);
  const net = Number(data.finance.revenue) - Number(data.finance.expenses);

  return (
    <div>
      <PageHeader
        eyebrow="Control center"
        title={`Good to see you, ${user.name}`}
        description="A live operational view of Nexa Labs. Every number below is read from the database; empty states mean there is no data yet."
        actions={
          <>
            <Link href="/tasks/new" className={buttonClass("primary")}>
              + New task
            </Link>
            <Link href="/agents" className={buttonClass("secondary")}>
              Manage agents
            </Link>
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge tone={data.databaseMode === "postgres" ? "green" : "cyan"}>
          {data.databaseMode === "postgres" ? "PostgreSQL" : "Embedded PostgreSQL"}
        </Badge>
        <span>DB latency {data.databaseLatencyMs} ms</span>
        <span>·</span>
        <Badge tone={configuredProviders.length > 0 ? "green" : "amber"}>
          {configuredProviders.length}/{data.providers.length} AI providers configured
        </Badge>
        {data.approvals > 0 && (
          <Link href="/approvals" className="text-amber-300 hover:text-amber-200">
            {data.approvals} approval{data.approvals === 1 ? "" : "s"} waiting
          </Link>
        )}
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Total agents"
          value={data.agents.total}
          hint={`${data.agents.active} active · ${data.agents.paused} paused`}
          href="/agents"
        />
        <Stat
          label="Agents with errors"
          value={data.agents.errors}
          hint={data.agents.errors > 0 ? "Review agent logs" : "No agent errors"}
          href="/agents"
          tone={data.agents.errors > 0 ? "text-red-300" : undefined}
        />
        <Stat
          label="Pending tasks"
          value={data.tasks.pending}
          hint={`${data.tasks.running} running · ${data.tasks.awaiting} awaiting approval`}
          href="/tasks"
        />
        <Stat
          label="Active projects"
          value={data.projects.active}
          hint={`${data.projects.total} total · ${data.projects.completed} completed`}
          href="/projects"
        />
        <Stat label="Clients" value={data.clients} hint="Registered client accounts" href="/clients" />
        <Stat
          label="Revenue recorded"
          value={formatCurrency(data.finance.revenue)}
          hint={`${formatCurrency(data.finance.outstanding)} outstanding`}
          href="/finance"
        />
        <Stat
          label="Expenses recorded"
          value={formatCurrency(data.finance.expenses)}
          hint={`Net ${formatCurrency(net)}`}
          href="/finance"
        />
        <Stat
          label="Running workflows"
          value={data.workflows.running}
          hint={`${data.workflows.succeeded} succeeded / ${data.workflows.failed} failed in 24h`}
          href="/workflows"
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Company activity"
            description="Audit log entries recorded by the server."
            action={
              <Link href="/settings" className="text-xs text-blue-400 hover:text-blue-300">
                Audit log
              </Link>
            }
          />
          {data.recentActivity.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">
              No activity recorded yet. Creating an agent, task or client will appear here.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {data.recentActivity.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-zinc-300">
                      <span className="font-medium">{entry.actorName ?? "System"}</span>{" "}
                      {entry.action.replaceAll(".", " ")} on {entry.entityType}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600">
                      {formatRelative(entry.createdAt)} · {entry.actorRole ?? "system"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Pending approvals"
            description="Sensitive actions waiting for a human decision."
            action={
              <Link href="/approvals" className="text-xs text-blue-400 hover:text-blue-300">
                Open approvals
              </Link>
            }
          />
          {data.pendingApprovals.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">Nothing is waiting for approval.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {data.pendingApprovals.map((approval) => (
                <li
                  key={approval.id}
                  className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-zinc-200">{approval.title}</p>
                    <Badge tone="amber">{approval.type.replaceAll("_", " ")}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {formatRelative(approval.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader
            title="Workflow executions"
            description="Latest recorded workflow runs."
            action={
              <Link href="/workflows" className="text-xs text-blue-400 hover:text-blue-300">
                Workflows
              </Link>
            }
          />
          {data.recentRuns.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">
              No workflow has run yet. Trigger one from the workflows page.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {data.recentRuns.map((run) => (
                <li key={run.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-zinc-300">{run.workflowName}</span>
                    <StatusBadge status={run.status} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    {formatRelative(run.startedAt)}
                    {run.durationMs !== null ? ` · ${run.durationMs} ms` : ""}
                  </p>
                  {run.error && <p className="mt-1 text-xs text-red-300">{run.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Agent execution health"
            description="Last 24 hours of real gateway calls."
          />
          <div className="mt-5 space-y-4">
            <ProgressBar
              value={executionSuccessRate ?? 0}
              label={
                executionSuccessRate === null
                  ? "No executions yet"
                  : `Success rate (${data.executions.succeeded}/${data.executions.total})`
              }
            />
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Mini label="Failed" value={String(data.executions.failed)} />
              <Mini label="Tokens" value={String(data.executions.tokens)} />
              <Mini label="Estimated cost" value={formatCurrency(data.executions.cost)} />
              <Mini
                label="Workflow success"
                value={workflowSuccessRate === null ? "—" : `${workflowSuccessRate}%`}
              />
            </div>
            {data.agentErrors.length > 0 && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                <p className="text-xs font-medium text-red-300">Agents needing attention</p>
                <ul className="mt-2 space-y-1">
                  {data.agentErrors.map((agent) => (
                    <li key={agent.id}>
                      <Link
                        href={`/agents/${agent.id}`}
                        className="text-xs text-red-200 hover:text-white"
                      >
                        {agent.name} · {formatRelative(agent.updatedAt)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="AI Gateway"
            description="Server-side provider configuration. Keys never reach the browser."
            action={
              <Link href="/settings" className="text-xs text-blue-400 hover:text-blue-300">
                Settings
              </Link>
            }
          />
          <ul className="mt-5 space-y-3">
            {data.providers.map((provider) => (
              <li key={provider.id} className="flex items-center justify-between gap-2 text-sm">
                <div>
                  <p className="text-zinc-300">{provider.label}</p>
                  <p className="text-xs text-zinc-600">{provider.defaultModel}</p>
                </div>
                <Badge tone={provider.configured ? "green" : "neutral"}>
                  {provider.configured ? "Configured" : "Not configured"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {data.unreadNotifications.length > 0 && (
        <Card className="mt-6">
          <CardHeader
            title="Notifications"
            description="Unread notifications for your account."
            action={
              <Link href="/settings" className="text-xs text-blue-400 hover:text-blue-300">
                Manage
              </Link>
            }
          />
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {data.unreadNotifications.map((notification) => (
              <li
                key={notification.id}
                className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
              >
                <p className="text-sm text-zinc-200">{notification.title}</p>
                <p className="mt-1 text-xs text-zinc-500">{notification.body}</p>
                <p className="mt-2 text-[11px] text-zinc-600">
                  {formatRelative(notification.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: string | number;
  hint: string;
  href: string;
  tone?: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-zinc-800 bg-[#111114] p-5 transition hover:border-zinc-700"
    >
      <p className="text-sm text-zinc-500">{label}</p>
      <p className={`mt-2 text-3xl font-semibold ${tone ?? "text-white"}`}>{value}</p>
      <p className="mt-1 text-xs text-zinc-600">{hint}</p>
    </Link>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3">
      <p className="text-xs text-zinc-600">{label}</p>
      <p className="mt-1 font-medium text-zinc-200">{value}</p>
    </div>
  );
}

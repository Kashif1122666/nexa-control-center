import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { getAnalyticsData } from "@/lib/analytics";
import { formatCurrency } from "@/lib/format";
import {
  LEAD_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const data = await getAnalyticsData();

  const successRate =
    data.executionTotals.total > 0
      ? Math.round(
          (data.executionTotals.succeeded / data.executionTotals.total) * 100,
        )
      : null;

  const maxExecutions = Math.max(
    1,
    ...data.executionsByDay.map((day) => day.total),
  );
  const maxRevenue = Math.max(
    1,
    ...data.revenueByMonth.map((month) => Number(month.total)),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Company"
        title="Analytics"
        description="Aggregates computed directly from stored records. Where there is no data, the page says so instead of showing invented numbers."
      />

      <div className="mt-4">
        <Badge tone={data.databaseMode === "postgres" ? "green" : "cyan"}>
          {data.databaseMode === "postgres" ? "PostgreSQL" : "Embedded PostgreSQL"}
        </Badge>
      </div>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Agent executions"
          value={String(data.executionTotals.total)}
          hint={`${data.executionTotals.succeeded} succeeded · ${data.executionTotals.failed} failed`}
        />
        <Metric
          label="Execution success"
          value={successRate === null ? "—" : `${successRate}%`}
          hint="All recorded gateway calls"
        />
        <Metric
          label="Tokens processed"
          value={data.executionTotals.tokens.toLocaleString()}
          hint={`Avg latency ${Math.round(Number(data.executionTotals.avgLatency))} ms`}
        />
        <Metric
          label="Estimated AI cost"
          value={formatCurrency(data.executionTotals.cost)}
          hint="Based on configured per-model pricing"
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Executions — last 14 days"
            description="Real calls through the AI Gateway."
          />
          {data.executionsByDay.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">
              No agent executions have been recorded. Run a task assigned to a configured
              provider to populate this chart.
            </p>
          ) : (
            <div className="mt-5 flex h-48 items-end gap-2">
              {data.executionsByDay.map((day) => (
                <div key={day.day} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-gradient-to-t from-blue-600 to-cyan-400"
                    style={{ height: `${(day.total / maxExecutions) * 100}%` }}
                    title={`${day.day}: ${day.total} runs (${day.failed} failed)`}
                  />
                  <span className="text-[10px] text-zinc-600">
                    {day.day.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Revenue by month"
            description="Recorded payments over the last six months."
          />
          {data.revenueByMonth.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">
              No payments recorded. Revenue appears here once payments are entered.
            </p>
          ) : (
            <div className="mt-5 flex h-48 items-end gap-3">
              {data.revenueByMonth.map((month) => (
                <div key={month.month} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-gradient-to-t from-emerald-600 to-emerald-400"
                    style={{
                      height: `${(Number(month.total) / maxRevenue) * 100}%`,
                    }}
                    title={`${month.month}: ${formatCurrency(month.total)}`}
                  />
                  <span className="text-[10px] text-zinc-600">{month.month}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Agents" description="By status and department." />
          <div className="mt-4 space-y-2">
            {data.agentsByStatus.length === 0 ? (
              <p className="text-sm text-zinc-500">No agents.</p>
            ) : (
              data.agentsByStatus.map((row) => (
                <div key={row.status} className="flex items-center justify-between text-sm">
                  <span className="capitalize text-zinc-400">{row.status}</span>
                  <span className="text-zinc-200">{row.count}</span>
                </div>
              ))
            )}
          </div>
          {data.agentsByDepartment.length > 0 && (
            <div className="mt-5 space-y-3 border-t border-zinc-800 pt-4">
              {data.agentsByDepartment.map((row) => (
                <ProgressBar
                  key={row.department}
                  value={
                    (row.count /
                      Math.max(1, ...data.agentsByDepartment.map((d) => d.count))) *
                    100
                  }
                  label={`${row.department} (${row.count})`}
                />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Tasks" description="Current distribution." />
          <div className="mt-4 space-y-2">
            {data.tasksByStatus.length === 0 ? (
              <p className="text-sm text-zinc-500">No tasks.</p>
            ) : (
              data.tasksByStatus.map((row) => (
                <div key={row.status} className="flex items-center justify-between text-sm">
                  <span className="text-zinc-400">{TASK_STATUS_LABELS[row.status]}</span>
                  <span className="text-zinc-200">{row.count}</span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Projects & leads" description="Status distribution." />
          <div className="mt-4 space-y-2">
            {data.projectsByStatus.map((row) => (
              <div key={row.status} className="flex items-center justify-between text-sm">
                <span className="text-zinc-400">{PROJECT_STATUS_LABELS[row.status]}</span>
                <span className="text-zinc-200">{row.count}</span>
              </div>
            ))}
            {data.projectsByStatus.length === 0 && (
              <p className="text-sm text-zinc-500">No projects.</p>
            )}
          </div>
          {data.leadsByStatus.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-zinc-800 pt-4">
              {data.leadsByStatus.map((row) => (
                <div key={row.status} className="flex items-center justify-between text-sm">
                  <span className="text-zinc-400">{LEAD_STATUS_LABELS[row.status]}</span>
                  <span className="text-zinc-200">
                    {row.count} · {formatCurrency(row.value)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Provider usage" description="Executions grouped by provider." />
          {data.providerUsage.length === 0 ? (
            <p className="mt-5 text-sm text-zinc-500">No executions recorded.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.providerUsage.map((row) => (
                <div
                  key={row.provider ?? "unknown"}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="text-zinc-400">{row.provider ?? "unset"}</span>
                  <span className="text-zinc-200">
                    {row.count} runs · {row.tokens.toLocaleString()} tokens
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Approvals"
            description="Human decision throughput."
          />
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Mini label="Total" value={String(data.approvalStats.total)} />
            <Mini label="Pending" value={String(data.approvalStats.pending)} />
            <Mini label="Approved" value={String(data.approvalStats.approved)} />
            <Mini label="Rejected" value={String(data.approvalStats.rejected)} />
          </div>
          <p className="mt-4 text-xs text-zinc-500">
            Average decision time:{" "}
            {Number(data.approvalStats.avgHours) > 0
              ? `${Number(data.approvalStats.avgHours).toFixed(1)} hours`
              : "not enough data"}
          </p>
        </Card>
      </div>

      {data.executionTotals.total === 0 && data.tasksByStatus.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="Not enough data yet"
            description="This page fills in as agents execute tasks, clients are added and payments are recorded."
          />
        </div>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
      <p className="mt-1 text-xs text-zinc-600">{hint}</p>
    </div>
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

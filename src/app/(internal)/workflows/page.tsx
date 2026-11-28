import { desc, eq } from "drizzle-orm";

import { ApiButton } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { workflowRuns, workflows } from "@/db/schema";
import { formatDateTime, formatRelative } from "@/lib/format";
import { implementedWorkflowIds } from "@/lib/workflows/runner";

export const dynamic = "force-dynamic";

export default async function WorkflowsPage() {
  const db = await getDb();

  const rows = await db.select().from(workflows).orderBy(workflows.name);
  const runs = await db
    .select({
      run: workflowRuns,
      workflowName: workflows.name,
    })
    .from(workflowRuns)
    .innerJoin(workflows, eq(workflows.id, workflowRuns.workflowId))
    .orderBy(desc(workflowRuns.startedAt))
    .limit(30);

  const latestByWorkflow = new Map<string, (typeof runs)[number]>();
  for (const entry of runs) {
    if (!latestByWorkflow.has(entry.run.workflowId)) {
      latestByWorkflow.set(entry.run.workflowId, entry);
    }
  }

  const schedulerConfigured = Boolean(
    process.env.INNGEST_EVENT_KEY && process.env.INNGEST_SIGNING_KEY,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Company"
        title="Workflows"
        description="Real internal runners for recurring operations. Every run is persisted with its output, duration and any error."
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge tone={schedulerConfigured ? "green" : "amber"}>
          {schedulerConfigured ? "Inngest scheduler configured" : "Inngest scheduler not configured"}
        </Badge>
        <span>
          Manual runs work without Inngest. Cron triggers require Inngest keys and a running
          dev/cloud server.
        </span>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {rows.length === 0 ? (
          <EmptyState
            title="No workflows registered"
            description="Run the database seed to register the built-in workflow catalog."
          />
        ) : (
          rows.map((workflow) => {
            const latest = latestByWorkflow.get(workflow.id);
            const implemented = implementedWorkflowIds.includes(workflow.id);
            return (
              <Card key={workflow.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-white">{workflow.name}</h2>
                      <Badge tone={workflow.enabled ? "green" : "neutral"}>
                        {workflow.enabled ? "enabled" : "disabled"}
                      </Badge>
                      <Badge tone={implemented ? "blue" : "red"}>
                        {implemented ? "implemented" : "not implemented"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm text-zinc-500">{workflow.description}</p>
                    <p className="mt-2 text-xs text-zinc-600">
                      {workflow.trigger} trigger
                      {workflow.schedule ? ` · ${workflow.schedule}` : ""}
                    </p>
                  </div>
                  <ApiButton
                    action={`/api/workflows/${workflow.id}/run`}
                    label="Run now"
                    variant="primary"
                    pendingLabel="Running…"
                    successMessage="Workflow finished."
                    confirmMessage={`Run "${workflow.name}" now?`}
                  />
                </div>

                <div className="mt-4 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-xs">
                  {latest ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500">Last run</span>
                        <StatusBadge status={latest.run.status} />
                      </div>
                      <p className="mt-1 text-zinc-400">
                        {formatDateTime(latest.run.startedAt)}
                        {latest.run.durationMs !== null
                          ? ` · ${latest.run.durationMs} ms`
                          : ""}
                      </p>
                      {latest.run.error && (
                        <p className="mt-1 text-red-300">{latest.run.error}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-zinc-600">This workflow has not run yet.</p>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Recent runs"
          description="Newest first. Output is stored as JSON in the database."
        />
        {runs.length === 0 ? (
          <p className="mt-5 text-sm text-zinc-500">No workflow runs recorded yet.</p>
        ) : (
          <div className="mt-5">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Workflow</Th>
                  <Th>Status</Th>
                  <Th>Trigger</Th>
                  <Th>Started</Th>
                  <Th>Duration</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {runs.map(({ run, workflowName }) => (
                  <tr key={run.id} className="align-top">
                    <Td className="text-zinc-300">{workflowName}</Td>
                    <Td>
                      <StatusBadge status={run.status} />
                    </Td>
                    <Td className="text-zinc-500">{run.trigger}</Td>
                    <Td className="text-zinc-500">{formatRelative(run.startedAt)}</Td>
                    <Td className="text-zinc-500">
                      {run.durationMs !== null ? `${run.durationMs} ms` : "—"}
                    </Td>
                    <Td className="max-w-md text-xs text-zinc-500">
                      {run.error ? (
                        <span className="text-red-300">{run.error}</span>
                      ) : run.output ? (
                        <code className="line-clamp-2 break-all">
                          {JSON.stringify(run.output)}
                        </code>
                      ) : (
                        "—"
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </Card>
    </div>
  );
}

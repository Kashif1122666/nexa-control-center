import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import {
  EmptyState,
  Field,
  PageHeader,
  inputClass,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { approvals, clients, milestones, projects, tasks } from "@/db/schema";
import { formatRelative } from "@/lib/format";
import type { ApprovalStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ status?: string }> };

export default async function ApprovalsPage({ searchParams }: Props) {
  const params = await searchParams;
  const db = await getDb();

  const rows = await db
    .select({
      approval: approvals,
      projectName: projects.name,
      clientName: clients.name,
      milestoneTitle: milestones.title,
      taskTitle: tasks.title,
    })
    .from(approvals)
    .leftJoin(projects, eq(projects.id, approvals.projectId))
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(milestones, eq(milestones.id, approvals.milestoneId))
    .leftJoin(tasks, eq(tasks.id, approvals.taskId))
    .where(
      params.status && params.status !== "all"
        ? eq(approvals.status, params.status as ApprovalStatus)
        : undefined,
    )
    .orderBy(desc(approvals.createdAt))
    .limit(100);

  const [counts] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${approvals.status} = 'pending')::int`,
      approved: sql<number>`count(*) filter (where ${approvals.status} = 'approved')::int`,
      rejected: sql<number>`count(*) filter (where ${approvals.status} = 'rejected')::int`,
    })
    .from(approvals);

  const active = params.status ?? "pending";

  return (
    <div>
      <PageHeader
        eyebrow="Human oversight"
        title="Approvals"
        description="Sensitive actions pause here. Approvals are recorded with the decision maker, timestamp and note."
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label="Pending" value={counts?.pending ?? 0} />
        <Metric label="Approved" value={counts?.approved ?? 0} />
        <Metric label="Rejected" value={counts?.rejected ?? 0} />
      </section>

      <div className="mt-6 flex gap-1.5">
        {["pending", "approved", "rejected", "all"].map((status) => (
          <Link
            key={status}
            href={`/approvals?status=${status}`}
            className={`rounded-lg px-3 py-1.5 text-xs capitalize transition ${
              active === status
                ? "bg-blue-600 text-white"
                : "border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            }`}
          >
            {status}
          </Link>
        ))}
      </div>

      <div className="mt-5 space-y-4">
        {rows.length === 0 ? (
          <EmptyState
            title="No approvals"
            description="When an agent task requires approval or a client approval is requested, it will appear here."
          />
        ) : (
          rows.map(({ approval, projectName, clientName, milestoneTitle, taskTitle }) => (
            <section
              key={approval.id}
              className="rounded-xl border border-zinc-800 bg-[#111114] p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={approval.type === "financial" ? "red" : "violet"}>
                      {approval.type.replaceAll("_", " ")}
                    </Badge>
                    <StatusBadge status={approval.status} />
                  </div>
                  <h2 className="mt-2 font-semibold text-white">{approval.title}</h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    {approval.description ?? "No additional context."}
                  </p>
                </div>
                <span className="text-xs text-zinc-600">
                  {formatRelative(approval.createdAt)}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-4 text-xs text-zinc-500">
                {taskTitle && <span>Task: {taskTitle}</span>}
                {milestoneTitle && <span>Milestone: {milestoneTitle}</span>}
                {projectName && <span>Project: {projectName}</span>}
                {clientName && <span>Client: {clientName}</span>}
              </div>

              {approval.status === "pending" ? (
                <div className="mt-4 grid gap-4 border-t border-zinc-800 pt-4 md:grid-cols-[1fr_2fr]">
                  <ApiForm
                    action={`/api/approvals/${approval.id}`}
                    method="PATCH"
                    submitLabel="Approve"
                    successMessage="Approval granted."
                  >
                    <input type="hidden" name="decision" value="approve" />
                    <Field label="Note">
                      <textarea name="note" rows={2} className={inputClass} />
                    </Field>
                  </ApiForm>
                  <ApiForm
                    action={`/api/approvals/${approval.id}`}
                    method="PATCH"
                    submitLabel="Reject"
                    variant="danger"
                    successMessage="Approval rejected."
                  >
                    <input type="hidden" name="decision" value="reject" />
                    <Field label="Reason for rejection">
                      <textarea name="note" rows={2} className={inputClass} />
                    </Field>
                  </ApiForm>
                </div>
              ) : (
                <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                  Decided {formatRelative(approval.decidedAt)}
                  {approval.decisionNote ? ` · ${approval.decisionNote}` : ""}
                </p>
              )}
            </section>
          ))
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

import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";

import { ApiButton, ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  Field,
  inputClass,
  PageHeader,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { agents, leadActivities, leads, proposals } from "@/db/schema";
import { formatCurrency, formatDate, formatRelative } from "@/lib/format";
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function LeadDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [row] = await db
    .select({ lead: leads, agentName: agents.name })
    .from(leads)
    .leftJoin(agents, eq(agents.id, leads.assignedAgentId))
    .where(eq(leads.id, id))
    .limit(1);

  if (!row) notFound();
  const { lead, agentName } = row;

  const activities = await db
    .select()
    .from(leadActivities)
    .where(eq(leadActivities.leadId, id))
    .orderBy(desc(leadActivities.createdAt))
    .limit(30);

  const leadProposals = await db
    .select()
    .from(proposals)
    .where(eq(proposals.leadId, id))
    .orderBy(desc(proposals.createdAt));

  return (
    <div>
      <PageHeader
        eyebrow="Lead"
        title={lead.companyName}
        description={lead.notes ?? "Sales opportunity"}
        actions={
          <>
            <Link href="/leads" className={buttonClass("secondary")}>
              All leads
            </Link>
            {!["won", "lost"].includes(lead.status) && (
              <ApiButton
                action={`/api/leads/${lead.id}/convert`}
                label="Convert to client"
                variant="primary"
                confirmMessage="Convert this lead into an active client?"
                successMessage="Lead converted."
                redirectTo="/clients"
              />
            )}
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <StatusBadge status={lead.status} label={LEAD_STATUS_LABELS[lead.status]} />
        {lead.contactName && <span>· {lead.contactName}</span>}
        {lead.email && <span>· {lead.email}</span>}
        {lead.phone && <span>· {lead.phone}</span>}
        <span>· {formatCurrency(lead.estimatedValue)} estimated</span>
        <span>· Follow up {formatDate(lead.followUpAt)}</span>
        {agentName && <span>· Agent {agentName}</span>}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Activity" description="Every status change and note." />
            <ApiForm
              action={`/api/leads/${lead.id}/activities`}
              submitLabel="Add note"
              successMessage="Activity recorded."
              resetOnSuccess
              variant="secondary"
              className="mt-4"
            >
              <div className="grid gap-3 sm:grid-cols-[1fr_3fr]">
                <Field label="Type">
                  <select name="type" className={inputClass} defaultValue="note">
                    <option value="note">Note</option>
                    <option value="call">Call</option>
                    <option value="email">Email</option>
                    <option value="meeting">Meeting</option>
                  </select>
                </Field>
                <Field label="Note">
                  <input name="note" required minLength={2} className={inputClass} />
                </Field>
              </div>
            </ApiForm>

            {activities.length === 0 ? (
              <p className="mt-5 text-sm text-zinc-500">No activity recorded yet.</p>
            ) : (
              <ul className="mt-5 space-y-3 border-t border-zinc-800 pt-4">
                {activities.map((activity) => (
                  <li key={activity.id} className="flex items-start gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500" />
                    <div>
                      <p className="text-zinc-300">{activity.note}</p>
                      <p className="text-xs text-zinc-600">
                        {activity.type} · {formatRelative(activity.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Proposals"
              description="Draft and send proposals; accepting one creates a project."
              action={
                <Link href="/proposals" className="text-xs text-blue-400 hover:text-blue-300">
                  All proposals
                </Link>
              }
            />
            {leadProposals.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No proposals for this lead yet. Create one from the proposals page.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {leadProposals.map((proposal) => (
                  <li
                    key={proposal.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      href={`/proposals/${proposal.id}`}
                      className="text-zinc-300 hover:text-blue-300"
                    >
                      {proposal.title}
                    </Link>
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500">
                        {formatCurrency(proposal.price, proposal.currency)}
                      </span>
                      <Badge tone="blue">{PROPOSAL_STATUS_LABELS[proposal.status]}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Edit lead" />
          <ApiForm
            action={`/api/leads/${lead.id}`}
            method="PATCH"
            submitLabel="Save changes"
            successMessage="Lead updated."
            variant="secondary"
            className="mt-4"
          >
            <Field label="Status">
              <select name="status" defaultValue={lead.status} className={inputClass}>
                {LEAD_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {LEAD_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Estimated value (USD)">
              <input
                name="estimatedValue"
                type="number"
                min="0"
                step="0.01"
                defaultValue={lead.estimatedValue ?? ""}
                className={inputClass}
              />
            </Field>
            <Field label="Follow up on">
              <input
                name="followUpAt"
                type="date"
                defaultValue={lead.followUpAt?.toISOString().slice(0, 10) ?? ""}
                className={inputClass}
              />
            </Field>
            <Field label="Notes">
              <textarea
                name="notes"
                rows={4}
                defaultValue={lead.notes ?? ""}
                className={inputClass}
              />
            </Field>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

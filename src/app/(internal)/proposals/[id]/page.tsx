import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, Field, inputClass, PageHeader } from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, leads, proposals } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/format";
import { serviceTypes } from "@/lib/projects/progress";
import { PROPOSAL_STATUSES, PROPOSAL_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ProposalDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [row] = await db
    .select({
      proposal: proposals,
      leadName: leads.companyName,
      leadId: leads.id,
      clientName: clients.name,
      clientId: clients.id,
    })
    .from(proposals)
    .leftJoin(leads, eq(leads.id, proposals.leadId))
    .leftJoin(clients, eq(clients.id, proposals.clientId))
    .where(eq(proposals.id, id))
    .limit(1);

  if (!row) notFound();
  const { proposal, leadName, leadId, clientName, clientId } = row;

  return (
    <div>
      <PageHeader
        eyebrow="Proposal"
        title={proposal.title}
        description={`${formatCurrency(proposal.price, proposal.currency)} · ${
          proposal.timeline ?? "timeline not set"
        }`}
        actions={
          <Link href="/proposals" className={buttonClass("secondary")}>
            All proposals
          </Link>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <StatusBadge
          status={proposal.status}
          label={PROPOSAL_STATUS_LABELS[proposal.status]}
        />
        <span>· Valid until {formatDate(proposal.validUntil)}</span>
        {clientId ? (
          <Link href={`/clients/${clientId}`} className="text-blue-400 hover:text-blue-300">
            · {clientName}
          </Link>
        ) : leadId ? (
          <Link href={`/leads/${leadId}`} className="text-blue-400 hover:text-blue-300">
            · Lead: {leadName}
          </Link>
        ) : (
          <span>· No client or lead attached</span>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Scope" />
          <p className="mt-4 whitespace-pre-wrap text-sm text-zinc-300">{proposal.scope}</p>

          <h3 className="mt-6 text-sm font-medium text-zinc-300">Deliverables</h3>
          {proposal.deliverables.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">No deliverables listed.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm text-zinc-400">
              {proposal.deliverables.map((deliverable) => (
                <li key={deliverable} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 rounded-full bg-blue-500" />
                  {deliverable}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Update status" />
            <ApiForm
              action={`/api/proposals/${proposal.id}`}
              method="PATCH"
              submitLabel="Save status"
              successMessage="Proposal updated."
              variant="secondary"
              className="mt-4"
            >
              <Field label="Status">
                <select name="status" defaultValue={proposal.status} className={inputClass}>
                  {PROPOSAL_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PROPOSAL_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Accept proposal"
              description="Creates a client (if needed) and a project with a milestone template."
            />
            {proposal.status === "accepted" ? (
              <p className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-300">
                This proposal has been accepted.
              </p>
            ) : (
              <ApiForm
                action={`/api/proposals/${proposal.id}/accept`}
                submitLabel="Accept and create project"
                successMessage="Proposal accepted and project created."
                redirectTo="/projects"
                confirmMessage="Accept this proposal and create a delivery project?"
                className="mt-4"
              >
                <Field label="Service type" hint="Chooses the milestone template.">
                  <select name="serviceType" className={inputClass} defaultValue="Website Development">
                    {serviceTypes.map((service) => (
                      <option key={service} value={service}>
                        {service}
                      </option>
                    ))}
                  </select>
                </Field>
              </ApiForm>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { desc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  Field,
  inputClass,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, leads, proposals } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/format";
import { PROPOSAL_STATUSES, PROPOSAL_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function ProposalsPage() {
  const db = await getDb();

  const rows = await db
    .select({
      proposal: proposals,
      leadName: leads.companyName,
      clientName: clients.name,
    })
    .from(proposals)
    .leftJoin(leads, eq(leads.id, proposals.leadId))
    .leftJoin(clients, eq(clients.id, proposals.clientId))
    .orderBy(desc(proposals.createdAt));

  const leadRows = await db
    .select({ id: leads.id, name: leads.companyName })
    .from(leads)
    .orderBy(leads.companyName);
  const clientRows = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  const acceptedValue = rows
    .filter(({ proposal }) => proposal.status === "accepted")
    .reduce((sum, { proposal }) => sum + Number(proposal.price), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Proposals"
        description="Draft, send and accept proposals. Accepting a proposal is a human decision and creates a project with a real milestone template."
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="All proposals"
            description={`${rows.length} total · ${formatCurrency(acceptedValue)} accepted value`}
          />
          <div className="mt-4">
            {rows.length === 0 ? (
              <p className="text-sm text-zinc-500">No proposals yet.</p>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Proposal</Th>
                    <Th>Lead / client</Th>
                    <Th>Price</Th>
                    <Th>Status</Th>
                    <Th>Valid until</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ proposal, leadName, clientName }) => (
                    <tr key={proposal.id}>
                      <Td>
                        <Link
                          href={`/proposals/${proposal.id}`}
                          className="font-medium text-zinc-200 hover:text-blue-300"
                        >
                          {proposal.title}
                        </Link>
                        <p className="text-xs text-zinc-600">{proposal.timeline ?? "—"}</p>
                      </Td>
                      <Td className="text-zinc-400">{clientName ?? leadName ?? "—"}</Td>
                      <Td className="text-zinc-300">
                        {formatCurrency(proposal.price, proposal.currency)}
                      </Td>
                      <Td>
                        <StatusBadge
                          status={proposal.status}
                          label={PROPOSAL_STATUS_LABELS[proposal.status]}
                        />
                      </Td>
                      <Td className="text-zinc-500">{formatDate(proposal.validUntil)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="New proposal" description="Attach a lead or an existing client." />
          <ApiForm
            action="/api/proposals"
            submitLabel="Create proposal"
            successMessage="Proposal created."
            resetOnSuccess
            className="mt-4"
          >
            <Field label="Title">
              <input name="title" required minLength={3} className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Lead">
                <select name="leadId" className={inputClass} defaultValue="">
                  <option value="">No lead</option>
                  {leadRows.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Client">
                <select name="clientId" className={inputClass} defaultValue="">
                  <option value="">No client</option>
                  {clientRows.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Scope">
              <textarea name="scope" required minLength={10} rows={4} className={inputClass} />
            </Field>
            <Field label="Deliverables" hint="One per line.">
              <textarea name="deliverables" rows={3} className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Price">
                <input
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  className={inputClass}
                />
              </Field>
              <Field label="Currency">
                <input name="currency" defaultValue="USD" maxLength={3} className={inputClass} />
              </Field>
              <Field label="Status">
                <select name="status" className={inputClass} defaultValue="draft">
                  {PROPOSAL_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {PROPOSAL_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Timeline">
                <input name="timeline" className={inputClass} placeholder="8 weeks" />
              </Field>
              <Field label="Valid until">
                <input name="validUntil" type="date" className={inputClass} />
              </Field>
            </div>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

import Link from "next/link";
import { desc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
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
import { agents, leads } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/format";
import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const db = await getDb();

  const rows = await db
    .select({
      lead: leads,
      agentName: agents.name,
    })
    .from(leads)
    .leftJoin(agents, eq(agents.id, leads.assignedAgentId))
    .orderBy(desc(leads.updatedAt));

  const agentRows = await db
    .select({ id: agents.id, name: agents.name })
    .from(agents)
    .orderBy(agents.name);

  const pipeline = rows
    .filter(({ lead }) => !["won", "lost"].includes(lead.status))
    .reduce((sum, { lead }) => sum + Number(lead.estimatedValue ?? 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Leads"
        description="Sales pipeline with real follow-up dates. Converting a lead creates a client record; it does not fabricate a signed contract."
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="Pipeline"
            description={`${rows.length} leads · ${formatCurrency(pipeline)} open estimated value`}
          />
          <div className="mt-4">
            {rows.length === 0 ? (
              <p className="text-sm text-zinc-500">No leads yet.</p>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Company</Th>
                    <Th>Contact</Th>
                    <Th>Status</Th>
                    <Th>Value</Th>
                    <Th>Follow up</Th>
                    <Th>Agent</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ lead, agentName }) => (
                    <tr key={lead.id}>
                      <Td>
                        <Link
                          href={`/leads/${lead.id}`}
                          className="font-medium text-zinc-200 hover:text-blue-300"
                        >
                          {lead.companyName}
                        </Link>
                        <p className="text-xs text-zinc-600">{lead.source ?? "—"}</p>
                      </Td>
                      <Td className="text-zinc-400">
                        {lead.contactName ?? "—"}
                        {lead.email && (
                          <p className="text-xs text-zinc-600">{lead.email}</p>
                        )}
                      </Td>
                      <Td>
                        <StatusBadge
                          status={lead.status}
                          label={LEAD_STATUS_LABELS[lead.status]}
                        />
                      </Td>
                      <Td className="text-zinc-400">
                        {formatCurrency(lead.estimatedValue)}
                      </Td>
                      <Td className="text-zinc-500">{formatDate(lead.followUpAt)}</Td>
                      <Td className="text-zinc-500">{agentName ?? "—"}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="New lead" description="Capture a sales opportunity." />
          <ApiForm
            action="/api/leads"
            submitLabel="Create lead"
            successMessage="Lead created."
            resetOnSuccess
            className="mt-4"
          >
            <Field label="Company name">
              <input name="companyName" required minLength={2} className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Contact name">
                <input name="contactName" className={inputClass} />
              </Field>
              <Field label="Email">
                <input name="email" type="email" className={inputClass} />
              </Field>
              <Field label="Phone">
                <input name="phone" className={inputClass} />
              </Field>
              <Field label="Industry">
                <input name="industry" className={inputClass} />
              </Field>
            </div>
            <Field label="Website">
              <input name="website" type="url" className={inputClass} placeholder="https://…" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Source">
                <input name="source" className={inputClass} placeholder="Referral, website…" />
              </Field>
              <Field label="Status">
                <select name="status" className={inputClass} defaultValue="new">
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
                  className={inputClass}
                />
              </Field>
              <Field label="Follow up on">
                <input name="followUpAt" type="date" className={inputClass} />
              </Field>
            </div>
            <Field label="Assigned agent (optional)">
              <select name="assignedAgentId" className={inputClass} defaultValue="">
                <option value="">Unassigned</option>
                {agentRows.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Notes">
              <textarea name="notes" rows={2} className={inputClass} />
            </Field>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

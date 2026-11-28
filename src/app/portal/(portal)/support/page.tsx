import { ApiForm } from "@/components/ui/api-form";
import { StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";
import { getPortalTickets } from "@/lib/portal/service";

export const dynamic = "force-dynamic";

export default async function PortalSupportPage() {
  const user = await requireClientUser();
  const tickets = await getPortalTickets(user.clientId);

  return (
    <div>
      <PageHeader
        eyebrow="Support"
        title="Support tickets"
        description="Report an issue or ask a question. The team sees your ticket immediately."
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Your tickets"
            description={`${tickets.length} total`}
          />
          {tickets.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No tickets yet"
                description="Open a ticket with the form on the right."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {tickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-medium text-zinc-200">{ticket.subject}</p>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ticket.priority} />
                      <StatusBadge status={ticket.status} />
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-400">
                    {ticket.description}
                  </p>
                  <p className="mt-2 text-xs text-zinc-600">
                    Opened {formatRelative(ticket.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Open a ticket" description="We will reply through the portal." />
          <ApiForm
            action="/api/portal/support"
            submitLabel="Submit ticket"
            successMessage="Ticket created."
            resetOnSuccess
            className="mt-4"
          >
            <Field label="Subject">
              <input name="subject" required minLength={3} className={inputClass} />
            </Field>
            <Field label="Priority">
              <select name="priority" className={inputClass} defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </Field>
            <Field label="Description">
              <textarea
                name="description"
                required
                minLength={10}
                rows={6}
                className={inputClass}
              />
            </Field>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

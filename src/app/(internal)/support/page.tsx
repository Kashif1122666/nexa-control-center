import { desc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  TableWrap,
  Td,
  Th,
  inputClass,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, supportTickets } from "@/db/schema";
import { formatRelative } from "@/lib/format";
import { TICKET_STATUSES } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const db = await getDb();
  const rows = await db
    .select({ ticket: supportTickets, clientName: clients.name })
    .from(supportTickets)
    .leftJoin(clients, eq(clients.id, supportTickets.clientId))
    .orderBy(desc(supportTickets.createdAt));

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Support"
        description="Tickets submitted from the client portal. Status changes are recorded in the audit log."
      />

      <Card className="mt-6">
        <CardHeader title="All tickets" description={`${rows.length} total`} />
        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No support tickets"
              description="Client portal tickets will appear here."
            />
          </div>
        ) : (
          <div className="mt-4">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Ticket</Th>
                  <Th>Client</Th>
                  <Th>Priority</Th>
                  <Th>Status</Th>
                  <Th>Opened</Th>
                  <Th>Update</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ ticket, clientName }) => (
                  <tr key={ticket.id} className="align-top">
                    <Td>
                      <p className="font-medium text-zinc-200">{ticket.subject}</p>
                      <p className="mt-1 max-w-md whitespace-pre-wrap text-xs text-zinc-500">
                        {ticket.description}
                      </p>
                    </Td>
                    <Td className="text-zinc-400">{clientName ?? "—"}</Td>
                    <Td>
                      <StatusBadge status={ticket.priority} />
                    </Td>
                    <Td>
                      <StatusBadge status={ticket.status} />
                    </Td>
                    <Td className="text-zinc-500">{formatRelative(ticket.createdAt)}</Td>
                    <Td>
                      <ApiForm
                        action={`/api/support/${ticket.id}`}
                        method="PATCH"
                        submitLabel="Save"
                        successMessage="Ticket updated."
                        variant="secondary"
                        className="flex items-center gap-2 space-y-0"
                      >
                        <select
                          name="status"
                          defaultValue={ticket.status}
                          className={`${inputClass} w-36`}
                        >
                          {TICKET_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </ApiForm>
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

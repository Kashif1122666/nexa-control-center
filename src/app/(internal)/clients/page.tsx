import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";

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
import { clients, projects, users } from "@/db/schema";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const db = await getDb();

  const rows = await db
    .select({
      client: clients,
      projectCount: sql<number>`(
        select count(*)::int from projects p where p.client_id = ${clients.id}
      )`,
      portalUsers: sql<number>`(
        select count(*)::int from users u where u.client_id = ${clients.id} and u.role = 'client'
      )`,
    })
    .from(clients)
    .orderBy(desc(clients.createdAt));

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Clients"
        description="Client accounts and portal access. Portal logins are real database users scoped to one client."
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="All clients" description={`${rows.length} registered`} />
          <div className="mt-4">
            {rows.length === 0 ? (
              <p className="text-sm text-zinc-500">
                No clients yet. Add the first client with the form on the right.
              </p>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Client</Th>
                    <Th>Contact</Th>
                    <Th>Projects</Th>
                    <Th>Portal</Th>
                    <Th>Status</Th>
                    <Th>Since</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ client, projectCount, portalUsers }) => (
                    <tr key={client.id}>
                      <Td>
                        <Link
                          href={`/clients/${client.id}`}
                          className="font-medium text-zinc-200 hover:text-blue-300"
                        >
                          {client.name}
                        </Link>
                        <p className="text-xs text-zinc-600">{client.industry ?? "—"}</p>
                      </Td>
                      <Td className="text-zinc-400">
                        {client.contactName ?? "—"}
                        {client.email && (
                          <p className="text-xs text-zinc-600">{client.email}</p>
                        )}
                      </Td>
                      <Td className="text-zinc-400">{projectCount}</Td>
                      <Td>
                        <Badge tone={portalUsers > 0 ? "green" : "neutral"}>
                          {portalUsers > 0 ? "enabled" : "none"}
                        </Badge>
                      </Td>
                      <Td>
                        <StatusBadge status={client.status} />
                      </Td>
                      <Td className="text-zinc-500">{formatDate(client.createdAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="New client"
            description="Optionally create a portal login at the same time."
          />
          <ApiForm
            action="/api/clients"
            submitLabel="Create client"
            successMessage="Client created."
            resetOnSuccess
            className="mt-4"
          >
            <Field label="Company name">
              <input name="name" required minLength={2} className={inputClass} />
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
            <Field label="Notes">
              <textarea name="notes" rows={2} className={inputClass} />
            </Field>
            <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3">
              <p className="text-xs font-medium text-zinc-400">Client portal access (optional)</p>
              <div className="mt-3 space-y-3">
                <Field label="Portal email">
                  <input name="portalEmail" type="email" className={inputClass} />
                </Field>
                <Field label="Portal password" hint="Minimum 8 characters.">
                  <input
                    name="portalPassword"
                    type="password"
                    minLength={8}
                    className={inputClass}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
            </div>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

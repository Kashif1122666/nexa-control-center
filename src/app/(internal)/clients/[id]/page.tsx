import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, invoices, projects, users } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  INVOICE_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ClientDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();

  const [client] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  if (!client) notFound();

  const clientProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.clientId, id))
    .orderBy(desc(projects.createdAt));

  const clientInvoices = await db
    .select()
    .from(invoices)
    .where(eq(invoices.clientId, id))
    .orderBy(desc(invoices.createdAt));

  const portalUsers = await db
    .select({ id: users.id, email: users.email, name: users.name, isActive: users.isActive })
    .from(users)
    .where(eq(users.clientId, id));

  return (
    <div>
      <PageHeader
        eyebrow="Client"
        title={client.name}
        description={client.industry ?? "Client account"}
        actions={
          <>
            <Link href="/clients" className={buttonClass("secondary")}>
              All clients
            </Link>
            <Link href="/projects/new" className={buttonClass("primary")}>
              + New project
            </Link>
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <StatusBadge status={client.status} />
        {client.contactName && <span>· {client.contactName}</span>}
        {client.email && <span>· {client.email}</span>}
        {client.phone && <span>· {client.phone}</span>}
        {client.website && (
          <a href={client.website} className="text-blue-400 hover:text-blue-300">
            · website
          </a>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Projects"
              description={`${clientProjects.length} project${clientProjects.length === 1 ? "" : "s"}`}
            />
            {clientProjects.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No projects"
                  description="Create a project for this client to begin delivery."
                  action={
                    <Link href="/projects/new" className={buttonClass("primary", "sm")}>
                      Create project
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Project</Th>
                      <Th>Status</Th>
                      <Th>Budget</Th>
                      <Th>Due</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientProjects.map((project) => (
                      <tr key={project.id}>
                        <Td>
                          <Link
                            href={`/projects/${project.id}`}
                            className="text-zinc-200 hover:text-blue-300"
                          >
                            {project.name}
                          </Link>
                          <p className="text-xs text-zinc-600">{project.serviceType}</p>
                        </Td>
                        <Td>
                          <StatusBadge
                            status={project.status}
                            label={PROJECT_STATUS_LABELS[project.status]}
                          />
                        </Td>
                        <Td className="text-zinc-400">{formatCurrency(project.budget)}</Td>
                        <Td className="text-zinc-500">{formatDate(project.dueDate)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Invoices"
              description="Financial records for this client."
              action={
                <Link href="/finance" className="text-xs text-blue-400 hover:text-blue-300">
                  Finance
                </Link>
              }
            />
            {clientInvoices.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No invoices for this client.</p>
            ) : (
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Number</Th>
                      <Th>Total</Th>
                      <Th>Status</Th>
                      <Th>Due</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientInvoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <Td className="text-zinc-200">{invoice.number}</Td>
                        <Td className="text-zinc-300">
                          {formatCurrency(invoice.total, invoice.currency)}
                        </Td>
                        <Td>
                          <StatusBadge
                            status={invoice.status}
                            label={INVOICE_STATUS_LABELS[invoice.status]}
                          />
                        </Td>
                        <Td className="text-zinc-500">{formatDate(invoice.dueDate)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Edit client" />
            <ApiForm
              action={`/api/clients/${client.id}`}
              method="PATCH"
              submitLabel="Save changes"
              successMessage="Client updated."
              variant="secondary"
              className="mt-4"
            >
              <Field label="Company name">
                <input
                  name="name"
                  required
                  minLength={2}
                  defaultValue={client.name}
                  className={inputClass}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact name">
                  <input
                    name="contactName"
                    defaultValue={client.contactName ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Email">
                  <input
                    name="email"
                    type="email"
                    defaultValue={client.email ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Phone">
                  <input
                    name="phone"
                    defaultValue={client.phone ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Industry">
                  <input
                    name="industry"
                    defaultValue={client.industry ?? ""}
                    className={inputClass}
                  />
                </Field>
              </div>
              <Field label="Status">
                <select name="status" defaultValue={client.status} className={inputClass}>
                  <option value="active">Active</option>
                  <option value="prospect">Prospect</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
              <Field label="Notes">
                <textarea
                  name="notes"
                  rows={3}
                  defaultValue={client.notes ?? ""}
                  className={inputClass}
                />
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Portal access"
              description="Real client users scoped to this account."
            />
            {portalUsers.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No portal login. Create one by editing the client creation flow or adding a
                client user directly in the database.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {portalUsers.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <p className="text-zinc-200">{user.name}</p>
                      <p className="text-xs text-zinc-600">{user.email}</p>
                    </div>
                    <Badge tone={user.isActive ? "green" : "neutral"}>
                      {user.isActive ? "active" : "disabled"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-xs text-zinc-500">
              Portal URL: <span className="text-zinc-300">/portal</span>. The client can only
              read their own projects, invoices, tickets and messages.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

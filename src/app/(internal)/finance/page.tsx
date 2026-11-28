import { desc, eq, sql } from "drizzle-orm";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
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
import { clients, expenses, invoices, payments, projects } from "@/db/schema";
import { getFinanceSummary } from "@/lib/finance/service";
import { formatCurrency, formatDate, formatRelative } from "@/lib/format";
import { INVOICE_STATUSES, INVOICE_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const db = await getDb();

  const summary = await getFinanceSummary();

  const invoiceRows = await db
    .select({
      invoice: invoices,
      clientName: clients.name,
      projectName: projects.name,
      paid: sql<string>`coalesce((
        select sum(p.amount) from payments p where p.invoice_id = ${invoices.id}
      ), 0)::text`,
    })
    .from(invoices)
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .orderBy(desc(invoices.createdAt))
    .limit(50);

  const recentPayments = await db
    .select({
      payment: payments,
      invoiceNumber: invoices.number,
      clientName: clients.name,
    })
    .from(payments)
    .leftJoin(invoices, eq(invoices.id, payments.invoiceId))
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .orderBy(desc(payments.paidAt))
    .limit(15);

  const recentExpenses = await db
    .select({
      expense: expenses,
      projectName: projects.name,
    })
    .from(expenses)
    .leftJoin(projects, eq(projects.id, expenses.projectId))
    .orderBy(desc(expenses.incurredAt))
    .limit(15);

  const clientOptions = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  const projectOptions = await db
    .select({ id: projects.id, name: projects.name, clientId: projects.clientId })
    .from(projects)
    .orderBy(projects.name);

  const invoiceOptions = invoiceRows
    .filter((row) => row.invoice.status !== "paid" && row.invoice.status !== "void")
    .map((row) => ({
      id: row.invoice.id,
      label: `${row.invoice.number} · ${row.clientName ?? "Unknown client"} · ${formatCurrency(
        (Number(row.invoice.total) - Number(row.paid)).toFixed(2),
        row.invoice.currency,
      )} due`,
    }));

  const net = Number(summary.revenue) - Number(summary.expenses);

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Finance"
        description="Invoices, recorded payments and expenses. Totals are computed from stored records; no payment processor is connected, so payments must be recorded manually."
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Revenue recorded" value={formatCurrency(summary.revenue)} />
        <Metric label="Invoiced (non-void)" value={formatCurrency(summary.invoiced)} />
        <Metric label="Outstanding" value={formatCurrency(summary.outstanding)} />
        <Metric
          label="Expenses"
          value={formatCurrency(summary.expenses)}
          hint={`Net ${formatCurrency(net)}`}
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            title="Invoices"
            description="Every invoice is linked to a client and optionally a project."
          />
          {invoiceRows.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                title="No invoices yet"
                description="Create an invoice with the form on the right to start tracking billable work."
              />
            </div>
          ) : (
            <div className="mt-5">
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Client / project</Th>
                    <Th>Total</Th>
                    <Th>Paid</Th>
                    <Th>Status</Th>
                    <Th>Due</Th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceRows.map(({ invoice, clientName, projectName, paid }) => (
                    <tr key={invoice.id}>
                      <Td>
                        <p className="font-medium text-zinc-200">{invoice.number}</p>
                        <p className="text-xs text-zinc-600">
                          Issued {formatDate(invoice.issueDate)}
                        </p>
                      </Td>
                      <Td className="text-zinc-400">
                        {clientName ?? "—"}
                        {projectName && (
                          <p className="text-xs text-zinc-600">{projectName}</p>
                        )}
                      </Td>
                      <Td className="text-zinc-300">
                        {formatCurrency(invoice.total, invoice.currency)}
                      </Td>
                      <Td className="text-zinc-400">
                        {formatCurrency(paid, invoice.currency)}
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

        <div className="space-y-6">
          <Card>
            <CardHeader title="New invoice" description="Creates one line item." />
            {clientOptions.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                Add a client before creating an invoice.
              </p>
            ) : (
              <ApiForm
                action="/api/invoices"
                submitLabel="Create invoice"
                successMessage="Invoice created."
                resetOnSuccess
                className="mt-4"
              >
                <Field label="Client">
                  <select name="clientId" required className={inputClass}>
                    <option value="">Select a client…</option>
                    {clientOptions.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Project (optional)">
                  <select name="projectId" className={inputClass} defaultValue="">
                    <option value="">No project</option>
                    {projectOptions.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Line item">
                    <input
                      name="itemDescription"
                      required
                      minLength={2}
                      className={inputClass}
                      placeholder="Website redesign — phase 1"
                    />
                  </Field>
                  <Field label="Status">
                    <select name="status" className={inputClass} defaultValue="draft">
                      {INVOICE_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {INVOICE_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Quantity">
                    <input
                      name="itemQuantity"
                      type="number"
                      step="0.01"
                      min="0.01"
                      defaultValue="1"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Unit price (USD)">
                    <input
                      name="itemUnitPrice"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      className={inputClass}
                      placeholder="1200.00"
                    />
                  </Field>
                  <Field label="Tax">
                    <input
                      name="tax"
                      type="number"
                      step="0.01"
                      min="0"
                      defaultValue="0"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Due date">
                    <input name="dueDate" type="date" className={inputClass} />
                  </Field>
                </div>
                <Field label="Notes">
                  <textarea name="notes" rows={2} className={inputClass} />
                </Field>
              </ApiForm>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Record a payment"
              description="Manual entry only. No payment provider is connected."
            />
            {invoiceOptions.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                There are no unpaid invoices to record a payment against.
              </p>
            ) : (
              <ApiForm
                action="/api/payments"
                submitLabel="Record payment"
                successMessage="Payment recorded."
                resetOnSuccess
                className="mt-4"
              >
                <Field label="Invoice">
                  <select name="invoiceId" required className={inputClass}>
                    <option value="">Select an invoice…</option>
                    {invoiceOptions.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>
                        {invoice.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Amount">
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Method">
                    <select name="method" className={inputClass} defaultValue="bank_transfer">
                      <option value="bank_transfer">Bank transfer</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                </div>
                <Field label="Reference (optional)">
                  <input name="reference" className={inputClass} />
                </Field>
              </ApiForm>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent payments" description="Recorded against invoices." />
          {recentPayments.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No payments recorded yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentPayments.map(({ payment, invoiceNumber, clientName }) => (
                <li
                  key={payment.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                >
                  <div>
                    <p className="text-sm text-zinc-200">
                      {formatCurrency(payment.amount)}{" "}
                      <span className="text-zinc-500">· {payment.method}</span>
                    </p>
                    <p className="text-xs text-zinc-600">
                      {invoiceNumber ?? "Invoice removed"} · {clientName ?? "—"} ·{" "}
                      {formatRelative(payment.paidAt)}
                    </p>
                  </div>
                  <Badge tone="green">received</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Expenses" description="Company costs, optionally tied to a project." />
          <ApiForm
            action="/api/expenses"
            submitLabel="Add expense"
            successMessage="Expense recorded."
            resetOnSuccess
            variant="secondary"
            className="mt-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <input
                  name="category"
                  required
                  minLength={2}
                  className={inputClass}
                  placeholder="Software"
                />
              </Field>
              <Field label="Amount">
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Description">
              <input
                name="description"
                required
                minLength={3}
                className={inputClass}
                placeholder="Monthly hosting"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Incurred on">
                <input name="incurredAt" type="date" className={inputClass} />
              </Field>
              <Field label="Project (optional)">
                <select name="projectId" className={inputClass} defaultValue="">
                  <option value="">No project</option>
                  {projectOptions.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </ApiForm>

          {recentExpenses.length > 0 && (
            <ul className="mt-5 space-y-2 border-t border-zinc-800 pt-4">
              {recentExpenses.map(({ expense, projectName }) => (
                <li
                  key={expense.id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="text-zinc-300">
                      {expense.description}{" "}
                      <span className="text-xs text-zinc-600">· {expense.category}</span>
                    </p>
                    <p className="text-xs text-zinc-600">
                      {formatDate(expense.incurredAt)}
                      {projectName ? ` · ${projectName}` : ""}
                    </p>
                  </div>
                  <span className="text-zinc-400">{formatCurrency(expense.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-zinc-600">{hint}</p>}
    </div>
  );
}

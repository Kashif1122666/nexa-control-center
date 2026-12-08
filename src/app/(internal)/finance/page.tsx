import { randomUUID } from "node:crypto";

import { desc, eq } from "drizzle-orm";
import Link from "next/link";

import { ApiButton, ApiForm } from "@/components/ui/api-form";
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
import { clients, expenses, invoices, payments, projects } from "@/db/schema";
import {
  getFinanceSummary,
  groupOpenBalances,
  listArrangements,
  listInvoices,
  listPaymentMethods,
} from "@/lib/finance/service";
import { formatCurrency, formatDate, formatRelative } from "@/lib/format";
import {
  BILLING_ARRANGEMENT_STATUS_LABELS,
  INVOICE_STATUSES,
  INVOICE_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    clientId?: string;
    projectId?: string;
  }>;
};

export default async function FinancePage({ searchParams }: Props) {
  const params = await searchParams;
  const db = await getDb();

  const [summary, invoiceRows, allInvoiceRows, arrangementRows, methods] =
    await Promise.all([
      getFinanceSummary(),
      listInvoices({
        q: params.q,
        status: params.status,
        clientId: params.clientId,
        projectId: params.projectId,
        limit: 100,
      }),
      listInvoices({ limit: 200 }),
      listArrangements({ limit: 25 }),
      listPaymentMethods(),
    ]);

  const [clientOptions, projectOptions, recentPayments, recentExpenses] =
    await Promise.all([
      db.select({ id: clients.id, name: clients.name }).from(clients).orderBy(clients.name),
      db
        .select({ id: projects.id, name: projects.name, clientId: projects.clientId })
        .from(projects)
        .orderBy(projects.name),
      db
        .select({
          payment: payments,
          invoiceNumber: invoices.number,
          clientName: clients.name,
        })
        .from(payments)
        .leftJoin(invoices, eq(invoices.id, payments.invoiceId))
        .leftJoin(clients, eq(clients.id, invoices.clientId))
        .orderBy(desc(payments.paidAt))
        .limit(12),
      db
        .select({ expense: expenses, projectName: projects.name })
        .from(expenses)
        .leftJoin(projects, eq(projects.id, expenses.projectId))
        .orderBy(desc(expenses.incurredAt))
        .limit(8),
    ]);

  const activeMethods = methods.filter((method) => method.isActive);
  const payableInvoices = allInvoiceRows
    .filter(
      ({ invoice, paid }) =>
        invoice.status !== "paid" &&
        invoice.status !== "void" &&
        Number(invoice.total) - Number(paid) > 0,
    )
    .map(({ invoice, clientName, paid }) => ({
      id: invoice.id,
      label: `${invoice.number} · ${clientName ?? "Unknown client"} · ${formatCurrency(
        (Number(invoice.total) - Number(paid)).toFixed(2),
        invoice.currency,
      )} due`,
    }));

  const net = Number(summary.revenue) - Number(summary.expenses);
  const hasFilters = Boolean(params.q || params.status || params.clientId || params.projectId);
  const paymentIdempotencyKey = randomUUID();

  const { overdue: overdueRows, upcoming: upcomingRows } =
    groupOpenBalances(allInvoiceRows);

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Finance & billing"
        description="Invoices, payment arrangements, manually recorded payments and expenses. No payment gateway is connected: every payment is confirmed by an authorized team member."
        actions={
          <Link href="/finance/invoices/new" className={buttonClass("primary")}>
            + New invoice
          </Link>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Outstanding"
          value={formatCurrency(summary.outstanding)}
          hint={`${formatCurrency(summary.overdue)} overdue`}
        />
        <Metric label="Payments received" value={formatCurrency(summary.revenue)} />
        <Metric
          label="Invoiced (non-cancelled)"
          value={formatCurrency(summary.invoiced)}
          hint={`${summary.openArrangements} open arrangement${summary.openArrangements === 1 ? "" : "s"}`}
        />
        <Metric
          label="Expenses"
          value={formatCurrency(summary.expenses)}
          hint={`Net ${formatCurrency(net)}`}
        />
      </section>

      <Card className="mt-6">
        <form method="get" action="/finance" className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="min-w-52 flex-1">
            <input
              name="q"
              defaultValue={params.q ?? ""}
              className={inputClass}
              placeholder="Invoice number or client name"
            />
          </Field>
          <Field label="Status" className="w-44">
            <select name="status" defaultValue={params.status ?? ""} className={inputClass}>
              <option value="">All statuses</option>
              {INVOICE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INVOICE_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Client" className="w-56">
            <select name="clientId" defaultValue={params.clientId ?? ""} className={inputClass}>
              <option value="">All clients</option>
              {clientOptions.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Project" className="w-56">
            <select name="projectId" defaultValue={params.projectId ?? ""} className={inputClass}>
              <option value="">All projects</option>
              {projectOptions.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" className={buttonClass("secondary", "md")}>
            Filter
          </button>
          {hasFilters && (
            <Link href="/finance" className={buttonClass("ghost", "md")}>
              Clear
            </Link>
          )}
        </form>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Overdue"
            description="Balances past their due date. The status is refreshed whenever a payment changes."
          />
          {overdueRows.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">Nothing overdue.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {overdueRows.slice(0, 6).map(({ invoice, clientName, paid }) => (
                <li
                  key={invoice.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm"
                >
                  <div>
                    <Link
                      href={`/finance/invoices/${invoice.id}`}
                      className="text-zinc-200 hover:text-blue-300"
                    >
                      {invoice.number}
                    </Link>
                    <p className="text-xs text-zinc-600">
                      {clientName ?? "—"} · due {formatDate(invoice.dueDate)}
                    </p>
                  </div>
                  <span className="text-red-300">
                    {formatCurrency(
                      Math.max(0, Number(invoice.total) - Number(paid)).toFixed(2),
                      invoice.currency,
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Upcoming"
            description="Open balances with a future due date, soonest first."
          />
          {upcomingRows.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No upcoming balances.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {upcomingRows.map(({ invoice, clientName, paid }) => (
                <li
                  key={invoice.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-sm"
                >
                  <div>
                    <Link
                      href={`/finance/invoices/${invoice.id}`}
                      className="text-zinc-200 hover:text-blue-300"
                    >
                      {invoice.number}
                    </Link>
                    <p className="text-xs text-zinc-600">
                      {clientName ?? "—"} · due {formatDate(invoice.dueDate)}
                    </p>
                  </div>
                  <span className="text-zinc-300">
                    {formatCurrency(
                      Math.max(0, Number(invoice.total) - Number(paid)).toFixed(2),
                      invoice.currency,
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="Invoices"
            description={`${invoiceRows.length} record${invoiceRows.length === 1 ? "" : "s"} shown. Balance is computed from received payments.`}
          />
          {invoiceRows.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                title={hasFilters ? "No matching invoices" : "No invoices yet"}
                description={
                  hasFilters
                    ? "Try a different search, status or client."
                    : "Create the first invoice to start tracking billable work."
                }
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
                    <Th>Balance</Th>
                    <Th>Status</Th>
                    <Th>Due</Th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceRows.map(({ invoice, clientName, projectName, paid }) => {
                    const balance = Math.max(0, Number(invoice.total) - Number(paid));
                    return (
                      <tr key={invoice.id}>
                        <Td>
                          <Link
                            href={`/finance/invoices/${invoice.id}`}
                            className="font-medium text-zinc-200 hover:text-blue-300"
                          >
                            {invoice.number}
                          </Link>
                          <p className="text-xs text-zinc-600">
                            Issued {formatDate(invoice.issueDate)}
                          </p>
                        </Td>
                        <Td className="text-zinc-400">
                          {clientName ?? "—"}
                          {projectName && <p className="text-xs text-zinc-600">{projectName}</p>}
                        </Td>
                        <Td className="text-zinc-300">
                          {formatCurrency(invoice.total, invoice.currency)}
                        </Td>
                        <Td className="text-zinc-400">
                          {formatCurrency(paid, invoice.currency)}
                        </Td>
                        <Td className="text-zinc-300">
                          {formatCurrency(balance.toFixed(2), invoice.currency)}
                        </Td>
                        <Td>
                          <StatusBadge
                            status={invoice.status}
                            label={INVOICE_STATUS_LABELS[invoice.status]}
                          />
                        </Td>
                        <Td className="text-zinc-500">{formatDate(invoice.dueDate)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Record a payment"
              description="Manual entry only. Selecting a payment method never records money."
            />
            {payableInvoices.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                There are no unpaid invoices with a remaining balance.
              </p>
            ) : (
              <ApiForm
                action="/api/payments"
                submitLabel="Record payment"
                successMessage="Payment recorded."
                resetOnSuccess
                className="mt-4"
              >
                <input type="hidden" name="idempotencyKey" value={paymentIdempotencyKey} />
                <Field label="Invoice">
                  <select name="invoiceId" required className={inputClass}>
                    <option value="">Select an invoice…</option>
                    {payableInvoices.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>
                        {invoice.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Amount received">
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
                    <select name="method" required className={inputClass}>
                      {activeMethods.map((method) => (
                        <option key={method.id} value={method.name}>
                          {method.name}
                        </option>
                      ))}
                      <option value="other">Other (describe in reference)</option>
                    </select>
                  </Field>
                  <Field label="Received on">
                    <input name="paidAt" type="date" className={inputClass} />
                  </Field>
                  <Field label="Reference / transaction ID">
                    <input name="reference" className={inputClass} />
                  </Field>
                </div>
                <Field label="Client-visible description (optional)">
                  <input
                    name="clientDescription"
                    className={inputClass}
                    placeholder="Deposit received with thanks"
                  />
                </Field>
                <Field label="Internal notes (optional)" hint="Never shown to the client.">
                  <input name="notes" className={inputClass} />
                </Field>
              </ApiForm>
            )}
          </Card>

          <Card>
            <CardHeader
              title="New payment arrangement"
              description="Negotiate terms and let the client choose a method."
            />
            {clientOptions.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">Add a client first.</p>
            ) : (
              <ApiForm
                action="/api/billing/arrangements"
                submitLabel="Create billing record"
                successMessage="Billing record created."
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
                <Field label="Title">
                  <input
                    name="title"
                    required
                    minLength={3}
                    className={inputClass}
                    placeholder="Website milestone 2 payment plan"
                  />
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
                <Field label="Invoice (optional)" hint="Defaults to the invoice's remaining balance.">
                  <select name="invoiceId" className={inputClass} defaultValue="">
                    <option value="">No invoice yet</option>
                    {allInvoiceRows
                      .filter(({ invoice }) => invoice.status !== "void")
                      .map(({ invoice, clientName }) => (
                        <option key={invoice.id} value={invoice.id}>
                          {invoice.number} · {clientName ?? "Unknown client"}
                        </option>
                      ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Proposed amount">
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Currency">
                    <input name="currency" defaultValue="USD" maxLength={3} className={inputClass} />
                  </Field>
                </div>
                <Field label="Payment terms">
                  <input
                    name="paymentTerms"
                    className={inputClass}
                    placeholder="50% upfront, 50% on delivery"
                  />
                </Field>
                <Field label="Due date">
                  <input name="dueDate" type="date" className={inputClass} />
                </Field>
                <Field label="Internal notes" hint="Never shown to the client.">
                  <input name="internalNotes" className={inputClass} />
                </Field>
              </ApiForm>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Payment methods"
              description="Manually configured options offered to clients."
            />
            <ul className="mt-4 space-y-2">
              {methods.map((method) => (
                <li
                  key={method.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                >
                  <div>
                    <p className="text-sm text-zinc-200">{method.name}</p>
                    <p className="max-w-md text-xs text-zinc-600">
                      {method.instructions ?? "No instructions"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={method.isActive ? "green" : "neutral"}>
                      {method.isActive ? "active" : "inactive"}
                    </Badge>
                    <ApiButton
                      action={`/api/billing/methods/${method.id}`}
                      method="PATCH"
                      body={{ isActive: !method.isActive }}
                      label={method.isActive ? "Deactivate" : "Activate"}
                      successMessage="Payment method updated."
                      variant="ghost"
                    />
                  </div>
                </li>
              ))}
            </ul>

            <ApiForm
              action="/api/billing/methods"
              submitLabel="Add method"
              successMessage="Payment method added."
              resetOnSuccess
              variant="secondary"
              className="mt-4 border-t border-zinc-800 pt-4"
            >
              <Field label="Name">
                <input
                  name="name"
                  required
                  minLength={2}
                  className={inputClass}
                  placeholder="Wire transfer (international)"
                />
              </Field>
              <Field label="Client instructions">
                <textarea name="instructions" rows={2} className={inputClass} />
              </Field>
            </ApiForm>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Payment arrangements"
          description="Payment method discussions and agreed terms. Selecting a method is not a payment."
        />
        {arrangementRows.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="No payment arrangements yet"
              description="Create one from the form above or from an invoice detail page."
            />
          </div>
        ) : (
          <div className="mt-5">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Record</Th>
                  <Th>Client / invoice</Th>
                  <Th>Amount</Th>
                  <Th>Selected method</Th>
                  <Th>Status</Th>
                  <Th>Updated</Th>
                </tr>
              </thead>
              <tbody>
                {arrangementRows.map(({ arrangement, clientName, invoiceNumber }) => (
                  <tr key={arrangement.id}>
                    <Td>
                      <Link
                        href={`/finance/arrangements/${arrangement.id}`}
                        className="font-medium text-zinc-200 hover:text-blue-300"
                      >
                        {arrangement.title}
                      </Link>
                    </Td>
                    <Td className="text-zinc-400">
                      {clientName ?? "—"}
                      {invoiceNumber && <p className="text-xs text-zinc-600">{invoiceNumber}</p>}
                    </Td>
                    <Td className="text-zinc-300">
                      {arrangement.amount
                        ? formatCurrency(arrangement.amount, arrangement.currency)
                        : "—"}
                    </Td>
                    <Td className="text-zinc-400">{arrangement.selectedMethodLabel ?? "—"}</Td>
                    <Td>
                      <StatusBadge
                        status={arrangement.status}
                        label={BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]}
                      />
                    </Td>
                    <Td className="text-zinc-500">{formatRelative(arrangement.updatedAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent payments" description="Confirmed receipts, including reversals." />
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
                      {formatCurrency(payment.amount, payment.currency)}{" "}
                      <span className="text-zinc-500">· {payment.method}</span>
                    </p>
                    <p className="text-xs text-zinc-600">
                      {invoiceNumber ?? "Invoice removed"} · {clientName ?? "—"} ·{" "}
                      {formatRelative(payment.paidAt)}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </p>
                  </div>
                  <Badge tone={payment.status === "reversed" ? "red" : "green"}>
                    {payment.status}
                  </Badge>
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

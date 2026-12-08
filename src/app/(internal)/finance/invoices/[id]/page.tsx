import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound } from "next/navigation";

import { BillingTimeline } from "@/components/finance/billing-timeline";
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
import { requireInternalUser } from "@/lib/auth/guards";
import { getInvoiceDetail } from "@/lib/finance/service";
import { formatCurrency, formatDate } from "@/lib/format";
import { ApiError } from "@/lib/http";
import {
  INVOICE_KIND_LABELS,
  INVOICE_STATUS_LABELS,
  MANUAL_INVOICE_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function InvoiceDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireInternalUser();

  let data;
  try {
    data = await getInvoiceDetail(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const {
    invoice,
    client,
    projectName,
    milestoneTitle,
    items,
    payments,
    arrangements,
    events,
    paymentMethods,
    paidCents,
    balanceCents,
    totalCents,
  } = data;

  const paymentIdempotencyKey = randomUUID();
  const isVoid = invoice.status === "void";
  const canRecordPayment = balanceCents > 0 && !isVoid;
  const manualStatus = MANUAL_INVOICE_STATUSES.includes(
    invoice.status as (typeof MANUAL_INVOICE_STATUSES)[number],
  )
    ? invoice.status
    : "";

  return (
    <div>
      <PageHeader
        eyebrow="Invoice"
        title={invoice.number}
        description={`${client?.name ?? "Unknown client"}${
          projectName ? ` · ${projectName}` : ""
        }${milestoneTitle ? ` · ${milestoneTitle}` : ""} · ${INVOICE_KIND_LABELS[invoice.kind]}`}
        actions={
          <>
            <Link href="/finance" className={buttonClass("secondary")}>
              Back to finance
            </Link>
            {client && (
              <Link href={`/clients/${client.id}`} className={buttonClass("secondary")}>
                Client
              </Link>
            )}
          </>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Total" value={formatCurrency(invoice.total, invoice.currency)} />
        <Metric label="Paid" value={formatCurrency((paidCents / 100).toFixed(2), invoice.currency)} />
        <Metric
          label="Balance"
          value={formatCurrency((balanceCents / 100).toFixed(2), invoice.currency)}
        />
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
          <p className="text-sm text-zinc-500">Status</p>
          <div className="mt-2">
            <StatusBadge
              status={invoice.status}
              label={INVOICE_STATUS_LABELS[invoice.status]}
            />
          </div>
          <p className="mt-2 text-xs text-zinc-600">
            {paidCents >= totalCents && totalCents > 0
              ? "Derived from recorded payments"
              : "Updated when payments change"}
          </p>
        </div>
        <Metric label="Due" value={formatDate(invoice.dueDate)} hint={`Issued ${formatDate(invoice.issueDate)}`} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Line items"
              description={invoice.description ?? "Invoice detail as stored on the server."}
            />
            <div className="mt-4">
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Description</Th>
                    <Th>Qty</Th>
                    <Th>Unit price</Th>
                    <Th>Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <Td className="text-zinc-300">{item.description}</Td>
                      <Td className="text-zinc-500">{item.quantity}</Td>
                      <Td className="text-zinc-500">
                        {formatCurrency(item.unitPrice, invoice.currency)}
                      </Td>
                      <Td className="text-zinc-300">
                        {formatCurrency(item.amount, invoice.currency)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>

            <dl className="mt-4 ml-auto max-w-xs space-y-2 text-sm">
              <div className="flex justify-between text-zinc-400">
                <dt>Subtotal</dt>
                <dd>{formatCurrency(invoice.subtotal, invoice.currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-400">
                <dt>Discount</dt>
                <dd>−{formatCurrency(invoice.discount, invoice.currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-400">
                <dt>Tax</dt>
                <dd>{formatCurrency(invoice.tax, invoice.currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-zinc-800 pt-2 font-semibold text-white">
                <dt>Total</dt>
                <dd>{formatCurrency(invoice.total, invoice.currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-400">
                <dt>Received</dt>
                <dd>{formatCurrency((paidCents / 100).toFixed(2), invoice.currency)}</dd>
              </div>
              <div className="flex justify-between text-zinc-200">
                <dt>Balance</dt>
                <dd>{formatCurrency((balanceCents / 100).toFixed(2), invoice.currency)}</dd>
              </div>
            </dl>

            {invoice.notes && (
              <p className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200/80">
                Internal note: {invoice.notes}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Payments"
              description="Only an authorized team member can confirm a payment. Recorded payments are never deleted."
            />
            {payments.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No payments recorded yet.</p>
            ) : (
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Received</Th>
                      <Th>Amount</Th>
                      <Th>Method / reference</Th>
                      <Th>Status</Th>
                      <Th>Recorded by</Th>
                      <Th>Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map(({ payment, recordedByName }) => (
                      <tr key={payment.id}>
                        <Td className="text-zinc-400">{formatDate(payment.paidAt)}</Td>
                        <Td className="text-zinc-200">
                          {formatCurrency(payment.amount, payment.currency)}
                        </Td>
                        <Td className="text-zinc-400">
                          {payment.method}
                          {payment.reference && (
                            <p className="text-xs text-zinc-600">{payment.reference}</p>
                          )}
                          {payment.clientDescription && (
                            <p className="text-xs text-zinc-600">
                              Client sees: {payment.clientDescription}
                            </p>
                          )}
                          {payment.notes && (
                            <p className="text-xs text-amber-200/60">
                              Internal: {payment.notes}
                            </p>
                          )}
                        </Td>
                        <Td>
                          <Badge tone={payment.status === "reversed" ? "red" : "green"}>
                            {PAYMENT_STATUS_LABELS[payment.status]}
                          </Badge>
                          {payment.status === "reversed" && payment.reversalReason && (
                            <p className="mt-1 text-xs text-zinc-600">
                              {payment.reversalReason}
                            </p>
                          )}
                        </Td>
                        <Td className="text-zinc-500">{recordedByName ?? "—"}</Td>
                        <Td>
                          {payment.status === "received" && user.role === "founder" ? (
                            <ApiForm
                              action={`/api/payments/${payment.id}/reverse`}
                              submitLabel="Reverse"
                              pendingLabel="Reversing…"
                              successMessage="Payment reversed."
                              confirmMessage="Reverse this payment? The original record is kept in the history."
                              variant="danger"
                              className="!space-y-2"
                            >
                              <input
                                name="reason"
                                required
                                minLength={3}
                                placeholder="Reason"
                                className={inputClass}
                              />
                            </ApiForm>
                          ) : (
                            <span className="text-xs text-zinc-600">—</span>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            )}

            {canRecordPayment ? (
              <ApiForm
                action="/api/payments"
                submitLabel="Record payment received"
                successMessage="Payment recorded."
                resetOnSuccess
                className="mt-5 border-t border-zinc-800 pt-5"
              >
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <input type="hidden" name="idempotencyKey" value={paymentIdempotencyKey} />
                <input type="hidden" name="currency" value={invoice.currency} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Amount received"
                    hint={`Balance ${formatCurrency((balanceCents / 100).toFixed(2), invoice.currency)}`}
                  >
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={(balanceCents / 100).toFixed(2)}
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Method">
                    <select name="method" required className={inputClass}>
                      {paymentMethods.map((method) => (
                        <option key={method.id} value={method.name}>
                          {method.name}
                        </option>
                      ))}
                      <option value="other">Other</option>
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
                  <input name="clientDescription" className={inputClass} />
                </Field>
                <Field label="Internal notes (optional)" hint="Never shown to the client.">
                  <input name="notes" className={inputClass} />
                </Field>
              </ApiForm>
            ) : (
              <p className="mt-5 border-t border-zinc-800 pt-5 text-sm text-zinc-500">
                {isVoid
                  ? "This invoice is cancelled; no further payments can be recorded."
                  : "This invoice is fully paid."}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Billing history"
              description="Every billing action with its actor. Client-visible entries are marked."
            />
            <BillingTimeline events={events} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Client" />
            <div className="mt-3 text-sm">
              <p className="text-zinc-200">{client?.name ?? "Unknown client"}</p>
              {client?.contactName && <p className="text-zinc-500">{client.contactName}</p>}
              {client?.email && <p className="text-zinc-500">{client.email}</p>}
              {client?.phone && <p className="text-zinc-500">{client.phone}</p>}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <Badge tone="blue">{invoice.currency}</Badge>
                <Badge tone="neutral">{INVOICE_KIND_LABELS[invoice.kind]}</Badge>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Invoice settings"
              description="Paid and partially paid statuses are derived from payments and cannot be set by hand."
            />
            <ApiForm
              action={`/api/invoices/${invoice.id}`}
              method="PATCH"
              submitLabel="Save invoice"
              successMessage="Invoice updated."
              className="mt-4"
            >
              <Field label="Manual status">
                <select name="status" defaultValue={manualStatus} className={inputClass}>
                  {manualStatus === "" && (
                    <option value="">
                      Keep derived status ({INVOICE_STATUS_LABELS[invoice.status]})
                    </option>
                  )}
                  {MANUAL_INVOICE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {INVOICE_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Due date">
                <input
                  name="dueDate"
                  type="date"
                  defaultValue={
                    invoice.dueDate ? invoice.dueDate.toISOString().slice(0, 10) : ""
                  }
                  className={inputClass}
                />
              </Field>
              <Field label="Payment terms">
                <input
                  name="paymentTerms"
                  defaultValue={invoice.paymentTerms ?? ""}
                  className={inputClass}
                />
              </Field>
              <Field label="Description">
                <input
                  name="description"
                  defaultValue={invoice.description ?? ""}
                  className={inputClass}
                />
              </Field>
              <Field label="Internal notes" hint="Never shown to the client.">
                <textarea
                  name="notes"
                  rows={2}
                  defaultValue={invoice.notes ?? ""}
                  className={inputClass}
                />
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="Payment arrangements"
              description="Method discussions and agreed terms for this invoice."
            />
            {arrangements.length > 0 ? (
              <ul className="mt-4 space-y-2">
                {arrangements.map((arrangement) => (
                  <li
                    key={arrangement.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/finance/arrangements/${arrangement.id}`}
                          className="text-sm font-medium text-zinc-200 hover:text-blue-300"
                        >
                          {arrangement.title}
                        </Link>
                        <p className="mt-1 text-xs text-zinc-600">
                          {arrangement.selectedMethodLabel ?? "No method selected"}
                        </p>
                      </div>
                      <StatusBadge status={arrangement.status} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                No arrangement yet. Create one to ask the client how they want to pay.
              </p>
            )}

            <ApiForm
              action="/api/billing/arrangements"
              submitLabel="Create arrangement"
              successMessage="Billing record created."
              resetOnSuccess
              variant="secondary"
              className="mt-4 border-t border-zinc-800 pt-4"
            >
              <input type="hidden" name="clientId" value={invoice.clientId} />
              <input type="hidden" name="invoiceId" value={invoice.id} />
              {invoice.projectId && (
                <input type="hidden" name="projectId" value={invoice.projectId} />
              )}
              {invoice.milestoneId && (
                <input type="hidden" name="milestoneId" value={invoice.milestoneId} />
              )}
              <Field label="Title">
                <input
                  name="title"
                  required
                  minLength={3}
                  defaultValue={`Payment arrangement · ${invoice.number}`}
                  className={inputClass}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Amount">
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={(balanceCents / 100).toFixed(2)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Currency">
                  <input
                    name="currency"
                    defaultValue={invoice.currency}
                    maxLength={3}
                    className={inputClass}
                  />
                </Field>
              </div>
              <Field label="Payment terms">
                <input
                  name="paymentTerms"
                  defaultValue={invoice.paymentTerms ?? ""}
                  className={inputClass}
                />
              </Field>
              <Field label="Due date">
                <input
                  name="dueDate"
                  type="date"
                  defaultValue={
                    invoice.dueDate ? invoice.dueDate.toISOString().slice(0, 10) : ""
                  }
                  className={inputClass}
                />
              </Field>
              <Field label="Internal notes">
                <input name="internalNotes" className={inputClass} />
              </Field>
            </ApiForm>
          </Card>
        </div>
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

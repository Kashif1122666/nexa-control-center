import Link from "next/link";
import { notFound } from "next/navigation";

import { BillingTimeline } from "@/components/finance/billing-timeline";
import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, Field, inputClass, PageHeader } from "@/components/ui/card";
import { requireInternalUser } from "@/lib/auth/guards";
import { ARRANGEMENT_TRANSITIONS, getArrangementDetail } from "@/lib/finance/service";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { ApiError } from "@/lib/http";
import {
  BILLING_ARRANGEMENT_STATUS_LABELS,
  type BillingArrangementStatus,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ArrangementDetailPage({ params }: Props) {
  const { id } = await params;
  await requireInternalUser();

  let data;
  try {
    data = await getArrangementDetail(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const { arrangement, client, invoice, projectName, messages, events, paymentMethods } =
    data;
  const isFinal = arrangement.status === "closed" || arrangement.status === "cancelled";
  const nextStatuses = ARRANGEMENT_TRANSITIONS[arrangement.status] ?? [];
  const activeMethods = paymentMethods.filter((method) => method.isActive);

  return (
    <div>
      <PageHeader
        eyebrow="Billing record"
        title={arrangement.title}
        description={`${client?.name ?? "Unknown client"}${
          projectName ? ` · ${projectName}` : ""
        }${invoice ? ` · ${invoice.number}` : ""}`}
        actions={
          <>
            <Link href="/finance" className={buttonClass("secondary")}>
              Back to finance
            </Link>
            {invoice && (
              <Link
                href={`/finance/invoices/${invoice.id}`}
                className={buttonClass("secondary")}
              >
                Open invoice
              </Link>
            )}
            {client && (
              <Link href={`/clients/${client.id}`} className={buttonClass("secondary")}>
                Client
              </Link>
            )}
          </>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Amount"
          value={
            arrangement.amount
              ? formatCurrency(arrangement.amount, arrangement.currency)
              : "Not agreed"
          }
        />
        <Metric
          label="Selected method"
          value={arrangement.selectedMethodLabel ?? "Not selected"}
        />
        <Metric label="Due" value={formatDate(arrangement.dueDate)} />
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
          <p className="text-sm text-zinc-500">Status</p>
          <div className="mt-2">
            <StatusBadge
              status={arrangement.status}
              label={BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]}
            />
          </div>
          <p className="mt-2 text-xs text-zinc-600">
            {arrangement.agreedAt
              ? `Agreed ${formatDate(arrangement.agreedAt)}`
              : "Terms not agreed yet"}
          </p>
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Discussion"
              description="Internal notes are never shown in the client portal."
            />
            {messages.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No messages yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {messages.map(({ message, authorName }) => (
                  <li
                    key={message.id}
                    className={
                      message.visibility === "internal"
                        ? "rounded-lg border border-amber-500/20 bg-amber-500/5 p-3"
                        : "rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-zinc-500">
                        {authorName ?? (message.authorRole === "client" ? "Client" : "Team")} ·{" "}
                        {message.authorRole}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge tone={message.visibility === "internal" ? "amber" : "blue"}>
                          {message.visibility === "internal" ? "internal note" : "client-visible"}
                        </Badge>
                        <span className="text-xs text-zinc-600">
                          {formatDateTime(message.createdAt)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">
                      {message.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <ApiForm
              action={`/api/billing/arrangements/${arrangement.id}/messages`}
              submitLabel="Post message"
              successMessage="Message posted."
              resetOnSuccess
              className="mt-5 border-t border-zinc-800 pt-5"
            >
              <Field label="Message">
                <textarea name="body" required rows={3} className={inputClass} />
              </Field>
              <Field label="Visibility">
                <select name="visibility" defaultValue="client" className={inputClass}>
                  <option value="client">Client-visible message</option>
                  <option value="internal">Internal note only</option>
                </select>
              </Field>
            </ApiForm>
          </Card>

          <Card>
            <CardHeader
              title="History"
              description="Changes to this billing record, with previous and new values."
            />
            <BillingTimeline events={events} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Terms and status"
              description="Agreeing terms requires a selected method and an amount."
            />
            {isFinal ? (
              <p className="mt-4 text-sm text-zinc-500">
                This billing record is {arrangement.status}; it is read-only.
              </p>
            ) : (
              <ApiForm
                action={`/api/billing/arrangements/${arrangement.id}`}
                method="PATCH"
                submitLabel="Save billing record"
                successMessage="Billing record updated."
                className="mt-4"
              >
                <Field label="Title">
                  <input
                    name="title"
                    defaultValue={arrangement.title}
                    minLength={3}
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
                      defaultValue={arrangement.amount ?? ""}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Currency">
                    <input
                      name="currency"
                      maxLength={3}
                      defaultValue={arrangement.currency}
                      className={inputClass}
                    />
                  </Field>
                </div>
                <Field label="Payment terms">
                  <input
                    name="paymentTerms"
                    defaultValue={arrangement.paymentTerms ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Due date">
                  <input
                    name="dueDate"
                    type="date"
                    defaultValue={
                      arrangement.dueDate
                        ? arrangement.dueDate.toISOString().slice(0, 10)
                        : ""
                    }
                    className={inputClass}
                  />
                </Field>
                <Field
                  label="Selected payment method"
                  hint="The client can select it in the portal, or staff can record it here."
                >
                  <select
                    name="selectedMethodId"
                    defaultValue={arrangement.selectedMethodId ?? ""}
                    className={inputClass}
                  >
                    <option value="">No method / custom below</option>
                    {paymentMethods.map((method) => (
                      <option key={method.id} value={method.id}>
                        {method.name}
                        {method.isActive ? "" : " (inactive)"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Custom or recorded method label">
                  <input
                    name="selectedMethodLabel"
                    defaultValue={arrangement.selectedMethodLabel ?? ""}
                    className={inputClass}
                    placeholder="Client will pay by cash on delivery"
                  />
                </Field>
                <Field label="Client response (recorded by staff)">
                  <textarea
                    name="clientResponse"
                    rows={2}
                    defaultValue={arrangement.clientResponse ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Internal notes" hint="Never shown to the client.">
                  <textarea
                    name="internalNotes"
                    rows={2}
                    defaultValue={arrangement.internalNotes ?? ""}
                    className={inputClass}
                  />
                </Field>
                <Field label="Status">
                  <select name="status" defaultValue="" className={inputClass}>
                    <option value="">
                      Keep {BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]}
                    </option>
                    {nextStatuses.map((status: BillingArrangementStatus) => (
                      <option key={status} value={status}>
                        {BILLING_ARRANGEMENT_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </Field>
              </ApiForm>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Ask the client how to pay"
              description="Sends a client-visible request. It never records a payment."
            />
            {isFinal ? (
              <p className="mt-4 text-sm text-zinc-500">This record is closed.</p>
            ) : activeMethods.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                Add an active payment method in Finance first.
              </p>
            ) : (
              <ApiForm
                action={`/api/billing/arrangements/${arrangement.id}/request`}
                submitLabel="Send payment method request"
                successMessage="Payment method request recorded."
                className="mt-4"
              >
                <Field
                  label="Offered methods"
                  hint="Hold Ctrl/Cmd to offer more than one."
                >
                  <select
                    name="offeredMethodIds"
                    multiple
                    size={Math.max(3, activeMethods.length)}
                    defaultValue={arrangement.offeredMethods.map((method) => method.id)}
                    className={inputClass}
                  >
                    {activeMethods.map((method) => (
                      <option key={method.id} value={method.id}>
                        {method.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Message to client">
                  <textarea
                    name="message"
                    rows={3}
                    className={inputClass}
                    placeholder="Please let us know which payment method works for you."
                  />
                </Field>
              </ApiForm>
            )}
          </Card>

          {(arrangement.clientResponse || arrangement.selectedMethodLabel) && (
            <Card>
              <CardHeader title="Client response" />
              <div className="mt-3 space-y-2 text-sm">
                <p className="text-zinc-300">
                  Method: {arrangement.selectedMethodLabel ?? "not selected"}
                </p>
                {arrangement.clientResponse && (
                  <p className="whitespace-pre-wrap text-zinc-400">
                    {arrangement.clientResponse}
                  </p>
                )}
              </div>
            </Card>
          )}

          {invoice && (
            <Card>
              <CardHeader title="Linked invoice" />
              <div className="mt-3 text-sm">
                <Link
                  href={`/finance/invoices/${invoice.id}`}
                  className="text-zinc-200 hover:text-blue-300"
                >
                  {invoice.number}
                </Link>
                <p className="mt-1 text-xs text-zinc-600">
                  {formatCurrency(invoice.total, invoice.currency)} ·{" "}
                  {BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]} · issued{" "}
                  {formatDate(invoice.issueDate)}
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, Field, inputClass, PageHeader } from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { getPortalArrangement } from "@/lib/portal/billing";
import { BILLING_ARRANGEMENT_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PortalBillingDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireClientUser();

  let data;
  try {
    data = await getPortalArrangement(user.clientId, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const { arrangement, messages, history, invoice } = data;
  const canRespond = ["method_requested", "client_responded"].includes(arrangement.status);
  const isFinal = ["closed", "cancelled"].includes(arrangement.status);

  return (
    <div>
      <PageHeader
        eyebrow="Billing record"
        title={arrangement.title}
        description="Agree a payment method and terms with Nexa Labs. Selecting a method does not record a payment."
        actions={
          <>
            <Link href="/portal/billing" className={buttonClass("secondary")}>
              All billing
            </Link>
            {invoice && (
              <Link
                href={`/portal/invoices/${invoice.id}`}
                className={buttonClass("secondary")}
              >
                Invoice {invoice.number}
              </Link>
            )}
          </>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Amount"
          value={
            arrangement.amount
              ? formatCurrency(arrangement.amount, arrangement.currency)
              : "To be agreed"
          }
        />
        <Metric
          label="Your method"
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
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Conversation"
              description="Messages shared between you and the Nexa Labs team."
            />
            {messages.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No messages yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {messages.map((message) => (
                  <li
                    key={message.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-zinc-500">
                        {message.authorRole === "client"
                          ? "You"
                          : (message.authorName ?? "Nexa Labs")}
                      </p>
                      <span className="text-xs text-zinc-600">
                        {formatDateTime(message.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">
                      {message.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {!isFinal && (
              <ApiForm
                action={`/api/portal/billing/${arrangement.id}/messages`}
                submitLabel="Send reply"
                successMessage="Reply sent."
                resetOnSuccess
                className="mt-5 border-t border-zinc-800 pt-5"
              >
                <Field label="Reply">
                  <textarea name="body" required rows={3} className={inputClass} />
                </Field>
              </ApiForm>
            )}
          </Card>

          <Card>
            <CardHeader title="History" description="Changes shared with you." />
            {history.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No activity yet.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {history.map((event) => (
                  <li key={event.id} className="text-sm">
                    <p className="text-zinc-300">
                      {event.action.replaceAll(".", " ").replaceAll("_", " ")}
                    </p>
                    <p className="text-xs text-zinc-600">
                      {formatDateTime(event.createdAt)}
                      {event.note ? ` · ${event.note}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Payment methods offered"
              description="Choose one in your response, or ask for another option."
            />
            {arrangement.offeredMethods.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No methods offered yet. The team will contact you.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {arrangement.offeredMethods.map((method) => (
                  <li
                    key={method.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <p className="text-sm text-zinc-200">{method.name}</p>
                    {method.instructions && (
                      <p className="mt-1 text-xs text-zinc-500">{method.instructions}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canRespond && (
            <Card>
              <CardHeader
                title="Your response"
                description="Pick an offered method or request a different one."
              />
              <ApiForm
                action={`/api/portal/billing/${arrangement.id}/respond`}
                submitLabel="Send response"
                successMessage="Your response was sent."
                className="mt-4"
              >
                <Field label="Choose a method">
                  <select
                    name="selectedMethodId"
                    defaultValue=""
                    className={inputClass}
                  >
                    <option value="">Discuss another option</option>
                    {arrangement.offeredMethods.map((method) => (
                      <option key={method.id} value={method.id}>
                        {method.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Or request another method"
                  hint="Do not combine this with a method selection."
                >
                  <input
                    name="customMethod"
                    className={inputClass}
                    placeholder="e.g. international wire transfer"
                  />
                </Field>
                <Field label="Message (optional)">
                  <textarea name="response" rows={3} className={inputClass} />
                </Field>
              </ApiForm>
            </Card>
          )}

          <Card>
            <CardHeader title="Agreed terms" />
            <dl className="mt-3 space-y-2 text-sm">
              <Row
                label="Amount"
                value={
                  arrangement.amount
                    ? formatCurrency(arrangement.amount, arrangement.currency)
                    : "Not agreed"
                }
              />
              <Row label="Method" value={arrangement.selectedMethodLabel ?? "Not selected"} />
              <Row label="Terms" value={arrangement.paymentTerms ?? "Not agreed"} />
              <Row label="Due" value={formatDate(arrangement.dueDate)} />
              <Row
                label="Agreed on"
                value={arrangement.agreedAt ? formatDate(arrangement.agreedAt) : "Not yet"}
              />
            </dl>
            {arrangement.clientResponse && (
              <div className="mt-4 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3">
                <p className="text-xs uppercase tracking-wide text-zinc-600">
                  Your last response
                </p>
                <p className="mt-1 text-sm text-zinc-400">{arrangement.clientResponse}</p>
              </div>
            )}
            {arrangement.status === "agreed" && (
              <Badge tone="green" className="mt-4">
                terms agreed
              </Badge>
            )}
          </Card>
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right text-zinc-300">{value}</dd>
    </div>
  );
}

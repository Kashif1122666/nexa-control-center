import Link from "next/link";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { getPortalBillingCenter } from "@/lib/portal/billing";
import {
  BILLING_ARRANGEMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function PortalBillingPage() {
  const user = await requireClientUser();
  const data = await getPortalBillingCenter(user.clientId);

  const awaitingResponse = data.arrangements.filter((arrangement) =>
    ["method_requested", "client_responded"].includes(arrangement.status),
  );
  const agreed = data.arrangements.filter((arrangement) => arrangement.status === "agreed");
  const receivedTotal = data.payments
    .filter((payment) => payment.status === "received")
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Payment arrangements"
        description="Agree how to pay, review terms and see the payment history Nexa Labs has confirmed."
        actions={
          <Link href="/portal/invoices" className={buttonClass("secondary")}>
            Invoices
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label="Awaiting your response" value={String(awaitingResponse.length)} />
        <Metric label="Agreed arrangements" value={String(agreed.length)} />
        <Metric label="Payments received" value={formatCurrency(receivedTotal.toFixed(2))} />
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Your billing records"
          description="Selecting a payment method does not mark anything as paid."
        />
        {data.arrangements.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No billing records yet"
              description="When the team asks about payment methods, the discussion appears here."
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.arrangements.map((arrangement) => (
              <li
                key={arrangement.id}
                className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/portal/billing/${arrangement.id}`}
                      className="font-medium text-zinc-200 hover:text-blue-300"
                    >
                      {arrangement.title}
                    </Link>
                    <p className="mt-1 text-xs text-zinc-600">
                      {arrangement.invoiceNumber ? `${arrangement.invoiceNumber} · ` : ""}
                      {arrangement.projectName ? `${arrangement.projectName} · ` : ""}
                      updated {formatDate(arrangement.updatedAt)}
                    </p>
                  </div>
                  <StatusBadge
                    status={arrangement.status}
                    label={BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]}
                  />
                </div>
                <p className="mt-2 text-sm text-zinc-400">
                  {arrangement.amount
                    ? formatCurrency(arrangement.amount, arrangement.currency)
                    : "Amount to be agreed"}
                  {arrangement.selectedMethodLabel
                    ? ` · ${arrangement.selectedMethodLabel}`
                    : ""}
                  {arrangement.paymentTerms ? ` · ${arrangement.paymentTerms}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Payments received" description="Confirmed by the Nexa Labs team." />
          {data.payments.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No payments recorded yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                >
                  <div>
                    <p className="text-sm text-zinc-200">
                      {formatCurrency(payment.amount, payment.currency)}{" "}
                      <span className="text-zinc-500">· {payment.method}</span>
                    </p>
                    <p className="text-xs text-zinc-600">
                      {payment.invoiceNumber} · {formatDate(payment.paidAt)}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </p>
                    {payment.clientDescription && (
                      <p className="mt-1 text-xs text-zinc-500">{payment.clientDescription}</p>
                    )}
                  </div>
                  <Badge tone={payment.status === "reversed" ? "red" : "green"}>
                    {PAYMENT_STATUS_LABELS[payment.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Billing history" description="Actions shared with you." />
          {data.history.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No billing activity yet.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {data.history.map((event) => (
                <li key={event.id} className="text-sm">
                  <p className="text-zinc-300">
                    {event.action.replaceAll(".", " ").replaceAll("_", " ")}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {formatDateTime(event.createdAt)}
                    {event.invoiceNumber ? ` · ${event.invoiceNumber}` : ""}
                    {event.arrangementTitle ? ` · ${event.arrangementTitle}` : ""}
                    {event.note ? ` · ${event.note}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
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

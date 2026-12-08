import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { getPortalInvoiceDetail } from "@/lib/portal/billing";
import {
  BILLING_ARRANGEMENT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PortalInvoiceDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireClientUser();

  let data;
  try {
    data = await getPortalInvoiceDetail(user.clientId, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const { invoice, items, payments, arrangements, history, balanceCents, paidCents, derivedStatus } =
    data;

  return (
    <div>
      <PageHeader
        eyebrow="Invoice"
        title={invoice.number}
        description={`Issued ${formatDate(invoice.issueDate)} · Due ${formatDate(
          invoice.dueDate,
        )}`}
        actions={
          <Link href="/portal/invoices" className={buttonClass("secondary")}>
            All invoices
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total" value={formatCurrency(invoice.total, invoice.currency)} />
        <Metric
          label="Paid"
          value={formatCurrency((paidCents / 100).toFixed(2), invoice.currency)}
        />
        <Metric
          label="Balance"
          value={formatCurrency((balanceCents / 100).toFixed(2), invoice.currency)}
        />
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
          <p className="text-sm text-zinc-500">Status</p>
          <div className="mt-2">
            <StatusBadge
              status={derivedStatus}
              label={INVOICE_STATUS_LABELS[derivedStatus]}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Items" description={invoice.description ?? undefined} />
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
            </dl>

            {invoice.paymentTerms && (
              <p className="mt-4 rounded-lg border border-zinc-800 bg-[#0d0d10] px-3 py-2 text-xs text-zinc-400">
                Payment terms: {invoice.paymentTerms}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Payments received"
              description="Confirmed manually by the Nexa Labs team."
            />
            {payments.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No payments confirmed yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div>
                      <p className="text-sm text-zinc-200">
                        {formatCurrency(payment.amount, payment.currency)}{" "}
                        <span className="text-zinc-500">· {payment.method}</span>
                      </p>
                      <p className="text-xs text-zinc-600">
                        {formatDate(payment.paidAt)}
                        {payment.reference ? ` · ${payment.reference}` : ""}
                      </p>
                      {payment.clientDescription && (
                        <p className="mt-1 text-xs text-zinc-500">
                          {payment.clientDescription}
                        </p>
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
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Payment arrangements"
              description="Discuss how to pay and agree on terms."
            />
            {arrangements.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                No payment discussion for this invoice yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {arrangements.map((arrangement) => (
                  <li
                    key={arrangement.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link
                        href={`/portal/billing/${arrangement.id}`}
                        className="text-sm font-medium text-zinc-200 hover:text-blue-300"
                      >
                        {arrangement.title}
                      </Link>
                      <StatusBadge
                        status={arrangement.status}
                        label={BILLING_ARRANGEMENT_STATUS_LABELS[arrangement.status]}
                      />
                    </div>
                    <p className="mt-1 text-xs text-zinc-600">
                      {arrangement.selectedMethodLabel ?? "No method selected"}
                      {arrangement.paymentTerms ? ` · ${arrangement.paymentTerms}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Billing history" />
            {history.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No history yet.</p>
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

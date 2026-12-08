import Link from "next/link";

import { StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatCurrency, formatDate } from "@/lib/format";
import { getPortalInvoices } from "@/lib/portal/service";
import { INVOICE_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function PortalInvoicesPage() {
  const user = await requireClientUser();
  const rows = await getPortalInvoices(user.clientId);

  const outstanding = rows
    .filter(({ invoice }) => !["paid", "void", "draft"].includes(invoice.status))
    .reduce((sum, { balance }) => sum + Number(balance), 0);

  const overdue = rows
    .filter(
      ({ invoice, derivedStatus }) =>
        derivedStatus === "overdue" && !["paid", "void", "draft"].includes(invoice.status),
    )
    .reduce((sum, { balance }) => sum + Number(balance), 0);

  const paidTotal = rows.reduce((sum, { paid }) => sum + Number(paid), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Invoices"
        description="Invoices issued to your account and the payments Nexa Labs has confirmed. Online payment is not connected; arrange payment with the team."
        actions={
          <Link href="/portal/billing" className={buttonClass("secondary")}>
            Payment arrangements
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label="Outstanding" value={formatCurrency(outstanding.toFixed(2))} />
        <Metric label="Overdue" value={formatCurrency(overdue.toFixed(2))} />
        <Metric label="Payments received" value={formatCurrency(paidTotal.toFixed(2))} />
      </div>

      <Card className="mt-6">
        <CardHeader title="All invoices" description="Only invoices shared with you are listed." />
        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No invoices yet"
              description="Invoices will appear here when the team issues them."
            />
          </div>
        ) : (
          <div className="mt-4">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Issued</Th>
                  <Th>Due</Th>
                  <Th>Total</Th>
                  <Th>Paid</Th>
                  <Th>Balance</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ invoice, paid, balance, derivedStatus }) => (
                  <tr key={invoice.id}>
                    <Td>
                      <Link
                        href={`/portal/invoices/${invoice.id}`}
                        className="font-medium text-zinc-200 hover:text-blue-300"
                      >
                        {invoice.number}
                      </Link>
                    </Td>
                    <Td className="text-zinc-500">{formatDate(invoice.issueDate)}</Td>
                    <Td className="text-zinc-500">{formatDate(invoice.dueDate)}</Td>
                    <Td className="text-zinc-300">
                      {formatCurrency(invoice.total, invoice.currency)}
                    </Td>
                    <Td className="text-zinc-400">
                      {formatCurrency(paid, invoice.currency)}
                    </Td>
                    <Td className="text-zinc-300">
                      {formatCurrency(balance, invoice.currency)}
                    </Td>
                    <Td>
                      <StatusBadge
                        status={derivedStatus}
                        label={INVOICE_STATUS_LABELS[derivedStatus]}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </Card>

      <p className="mt-4 text-xs text-zinc-600">
        A payment appears here only after Nexa Labs has confirmed receiving it.
        Selecting a payment method does not mark an invoice as paid.
      </p>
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

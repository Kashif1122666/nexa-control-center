import { StatusBadge } from "@/components/ui/badge";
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
    .reduce(
      (sum, { invoice, paid }) =>
        sum + Math.max(0, Number(invoice.total) - Number(paid)),
      0,
    );

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="Invoices"
        description="Invoices issued to your account. Online payment is not connected; contact the team to arrange payment."
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Metric label="Invoices" value={String(rows.length)} />
        <Metric label="Outstanding" value={formatCurrency(outstanding.toFixed(2))} />
        <Metric
          label="Paid invoices"
          value={String(rows.filter(({ invoice }) => invoice.status === "paid").length)}
        />
      </div>

      <Card className="mt-6">
        <CardHeader title="All invoices" />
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
                {rows.map(({ invoice, paid }) => {
                  const balance = Math.max(0, Number(invoice.total) - Number(paid));
                  return (
                    <tr key={invoice.id}>
                      <Td className="text-zinc-200">{invoice.number}</Td>
                      <Td className="text-zinc-500">{formatDate(invoice.issueDate)}</Td>
                      <Td className="text-zinc-500">{formatDate(invoice.dueDate)}</Td>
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
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          </div>
        )}
      </Card>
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

import { Badge } from "@/components/ui/badge";
import type { billingEvents } from "@/db/schema";
import { formatDateTime } from "@/lib/format";

type BillingEventRow = typeof billingEvents.$inferSelect;

const EVENT_LABELS: Record<string, string> = {
  "invoice.created": "Invoice created",
  "invoice.updated": "Invoice details updated",
  "invoice.status_changed": "Invoice status changed",
  "payment.recorded": "Payment recorded",
  "payment.reversed": "Payment reversed",
  "arrangement.created": "Payment arrangement created",
  "arrangement.updated": "Payment arrangement updated",
  "payment_method.requested": "Payment method requested",
  "payment_method.selected_by_client": "Client selected a payment method",
};

function eventSummary(event: BillingEventRow): string | null {
  const previous = event.previousValues ?? {};
  const next = event.newValues ?? {};

  if (previous.status || next.status) {
    return `${String(previous.status ?? "—")} → ${String(next.status ?? "—")}`;
  }
  if (next.amount) {
    return `${String(next.amount)} ${String(next.currency ?? "")}${
      next.method ? ` via ${String(next.method)}` : ""
    }`.trim();
  }
  if (next.offeredMethods) {
    return `Offered: ${(next.offeredMethods as string[]).join(", ")}`;
  }
  if (next.selectedMethodLabel) {
    return `Method: ${String(next.selectedMethodLabel)}`;
  }
  return null;
}

export function BillingTimeline({
  events,
  emptyLabel = "No billing events yet.",
  limit,
}: {
  events: Array<{ event: BillingEventRow; actorName: string | null }>;
  emptyLabel?: string;
  limit?: number;
}) {
  if (events.length === 0) {
    return <p className="mt-4 text-sm text-zinc-500">{emptyLabel}</p>;
  }

  const rows = typeof limit === "number" ? events.slice(0, limit) : events;

  return (
    <ol className="mt-4 space-y-3">
      {rows.map(({ event, actorName }) => {
        const summary = eventSummary(event);
        return (
          <li key={event.id} className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-zinc-200">
                {EVENT_LABELS[event.action] ??
                  event.action.replaceAll(".", " ").replaceAll("_", " ")}
              </p>
              <div className="flex items-center gap-2">
                <Badge tone={event.clientVisible ? "blue" : "neutral"}>
                  {event.clientVisible ? "client-visible" : "internal"}
                </Badge>
                <span className="text-xs text-zinc-600">
                  {formatDateTime(event.createdAt)}
                </span>
              </div>
            </div>
            {summary && <p className="mt-1 text-xs text-zinc-500">{summary}</p>}
            {event.note && <p className="mt-1 text-xs text-zinc-500">{event.note}</p>}
            <p className="mt-1 text-xs text-zinc-600">
              by {actorName ?? "System"} · {event.actorRole ?? "system"}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

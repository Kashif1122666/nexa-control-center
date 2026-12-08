import { cn } from "@/lib/format";

type Tone =
  | "neutral"
  | "blue"
  | "green"
  | "amber"
  | "red"
  | "violet"
  | "cyan";

const tones: Record<Tone, string> = {
  neutral: "border-zinc-700 bg-zinc-800/60 text-zinc-300",
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  green: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  red: "border-red-500/30 bg-red-500/10 text-red-300",
  violet: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  cyan: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
};

export function toneForStatus(status: string): Tone {
  switch (status) {
    case "working":
    case "running":
    case "completed":
    case "succeeded":
    case "approved":
    case "paid":
    case "won":
    case "active":
    case "resolved":
    case "received":
    case "agreed":
      return "green";
    case "idle":
    case "in_progress":
    case "assigned":
    case "sent":
    case "contacted":
    case "qualified":
    case "client_responded":
      return "blue";
    case "awaiting_approval":
    case "pending":
    case "awaiting_client":
    case "partially_paid":
    case "meeting_scheduled":
    case "negotiation":
    case "method_requested":
      return "amber";
    case "error":
    case "failed":
    case "rejected":
    case "overdue":
    case "lost":
    case "urgent":
    case "blocked":
    case "reversed":
    case "cancelled":
    case "void":
      return "red";
    case "paused":
    case "on_hold":
    case "proposal_sent":
    case "researching":
    case "responded":
      return "violet";
    default:
      return "neutral";
  }
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium capitalize",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  return (
    <Badge tone={toneForStatus(status)}>
      {(label ?? status).replaceAll("_", " ")}
    </Badge>
  );
}

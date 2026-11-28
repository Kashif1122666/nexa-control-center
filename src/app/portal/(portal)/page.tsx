import Link from "next/link";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatCurrency, formatRelative } from "@/lib/format";
import { getPortalOverview } from "@/lib/portal/service";
import { PROJECT_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function PortalOverviewPage() {
  const user = await requireClientUser();
  const data = await getPortalOverview(user.clientId);

  const awaiting = data.projects.flatMap(({ project, nextMilestone }) =>
    nextMilestone && nextMilestone.status === "awaiting_approval"
      ? [{ project, milestone: nextMilestone }]
      : [],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Welcome"
        title={data.client.name}
        description="Your live project status, invoices and updates from Nexa Labs."
        actions={
          <Link href="/portal/messages" className={buttonClass("primary")}>
            Message the team
          </Link>
        }
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Active projects" value={data.projects.filter(({ project }) => !["completed", "cancelled"].includes(project.status)).length} />
        <Metric label="Outstanding balance" value={formatCurrency(data.outstanding)} />
        <Metric label="Open tickets" value={data.openTickets} />
        <Metric label="Awaiting your approval" value={awaiting.length} />
      </section>

      {awaiting.length > 0 && (
        <Card className="mt-6 border-amber-500/30 bg-amber-500/5">
          <CardHeader
            title="Action needed"
            description="These milestones are waiting for your review."
          />
          <ul className="mt-4 space-y-2">
            {awaiting.map(({ project, milestone }) => (
              <li
                key={milestone.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-[#0d0d10] p-3"
              >
                <div>
                  <p className="text-sm text-zinc-200">{milestone.title}</p>
                  <p className="text-xs text-zinc-500">{project.name}</p>
                </div>
                <Link
                  href={`/portal/projects/${project.id}`}
                  className={buttonClass("primary", "sm")}
                >
                  Review
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Your projects"
            description="Progress is calculated from completed milestones."
            action={
              <Link href="/portal/projects" className="text-xs text-blue-400 hover:text-blue-300">
                All projects
              </Link>
            }
          />
          {data.projects.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No projects yet"
                description="When a project starts, it will appear here with milestones and updates."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {data.projects.map(({ project, progress, nextMilestone }) => (
                <li
                  key={project.id}
                  className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/portal/projects/${project.id}`}
                        className="font-medium text-zinc-200 hover:text-blue-300"
                      >
                        {project.name}
                      </Link>
                      <p className="text-xs text-zinc-600">{project.serviceType}</p>
                    </div>
                    <StatusBadge
                      status={project.status}
                      label={PROJECT_STATUS_LABELS[project.status]}
                    />
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={progress} />
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">
                    {nextMilestone
                      ? `Next: ${nextMilestone.title}`
                      : "All visible milestones are complete."}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Recent updates"
              description="Notes shared with you by the team."
            />
            {data.updates.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No updates yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.updates.map(({ update, projectName }) => (
                  <li key={update.id}>
                    <p className="text-sm font-medium text-zinc-200">{update.title}</p>
                    <p className="mt-1 text-sm text-zinc-400">{update.body}</p>
                    <p className="mt-1 text-xs text-zinc-600">
                      {projectName} · {formatRelative(update.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Billing"
              description="Invoices issued to your account."
              action={
                <Link href="/portal/invoices" className="text-xs text-blue-400 hover:text-blue-300">
                  Invoices
                </Link>
              }
            />
            {data.invoices.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No invoices yet.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {data.invoices.slice(0, 4).map(({ invoice, paid }) => (
                  <li
                    key={invoice.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <p className="text-zinc-300">{invoice.number}</p>
                      <p className="text-xs text-zinc-600">
                        Paid {formatCurrency(paid, invoice.currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-zinc-300">
                        {formatCurrency(invoice.total, invoice.currency)}
                      </p>
                      <StatusBadge status={invoice.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Need help?" description="Open a support ticket or message." />
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/portal/support" className={buttonClass("secondary", "sm")}>
                Support
              </Link>
              <Link href="/portal/messages" className={buttonClass("secondary", "sm")}>
                Messages
              </Link>
            </div>
            <p className="mt-3 text-xs text-zinc-600">
              <Badge tone="neutral">Secure</Badge> This portal is scoped to your client account.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

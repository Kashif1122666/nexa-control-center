import Link from "next/link";

import { StatusBadge } from "@/components/ui/badge";
import {
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { getPortalOverview } from "@/lib/portal/service";
import {
  PROJECT_PAYMENT_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function PortalProjectsPage() {
  const user = await requireClientUser();
  const data = await getPortalOverview(user.clientId);

  return (
    <div>
      <PageHeader
        eyebrow="Projects"
        title="Your projects"
        description="Every project listed here belongs to your account."
      />

      <div className="mt-6 space-y-4">
        {data.projects.length === 0 ? (
          <EmptyState
            title="No projects yet"
            description="Your Nexa Labs projects will appear here once delivery begins."
          />
        ) : (
          data.projects.map(({ project, progress, nextMilestone }) => (
            <Card key={project.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/portal/projects/${project.id}`}
                    className="text-lg font-semibold text-white hover:text-blue-300"
                  >
                    {project.name}
                  </Link>
                  <p className="mt-1 text-sm text-zinc-500">{project.description}</p>
                  <p className="mt-2 text-xs text-zinc-600">
                    {project.serviceType} · Due {formatDate(project.dueDate)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={project.paymentStatus}
                    label={PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}
                  />
                  <StatusBadge
                    status={project.status}
                    label={PROJECT_STATUS_LABELS[project.status]}
                  />
                </div>
              </div>
              <div className="mt-4">
                <ProgressBar value={progress} />
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                {nextMilestone
                  ? `Next milestone: ${nextMilestone.title}`
                  : "No open milestones."}
              </p>
              <div className="mt-4">
                <Link
                  href={`/portal/projects/${project.id}`}
                  className="text-sm text-blue-400 hover:text-blue-300"
                >
                  Open project →
                </Link>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { desc, eq } from "drizzle-orm";

import { StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  EmptyState,
  PageHeader,
  ProgressBar,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, milestones, projects } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/format";
import { computeProjectProgress } from "@/lib/projects/progress";
import {
  PROJECT_PAYMENT_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  type MilestoneStatus,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const db = await getDb();

  const rows = await db
    .select({
      project: projects,
      clientName: clients.name,
    })
    .from(projects)
    .leftJoin(clients, eq(clients.id, projects.clientId))
    .orderBy(desc(projects.updatedAt));

  const milestoneRows = await db
    .select({ projectId: milestones.projectId, status: milestones.status })
    .from(milestones);

  const milestonesByProject = new Map<string, Array<{ status: MilestoneStatus }>>();
  for (const milestone of milestoneRows) {
    const list = milestonesByProject.get(milestone.projectId) ?? [];
    list.push({ status: milestone.status });
    milestonesByProject.set(milestone.projectId, list);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Projects"
        description="Client delivery work with milestone-driven progress. Progress is derived from real milestone states, never entered by hand."
        actions={
          <Link href="/projects/new" className={buttonClass("primary")}>
            + New project
          </Link>
        }
      />

      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState
            title="No projects yet"
            description="Create a project from a client or accept a proposal to start delivery."
            action={
              <Link href="/projects/new" className={buttonClass("primary")}>
                Create a project
              </Link>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Project</Th>
                <Th>Client</Th>
                <Th>Status</Th>
                <Th>Payment</Th>
                <Th>Progress</Th>
                <Th>Budget</Th>
                <Th>Due</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ project, clientName }) => {
                const projectMilestones = milestonesByProject.get(project.id) ?? [];
                const progress = computeProjectProgress(projectMilestones);
                return (
                  <tr key={project.id} className="align-top">
                    <Td>
                      <Link
                        href={`/projects/${project.id}`}
                        className="font-medium text-zinc-200 hover:text-blue-300"
                      >
                        {project.name}
                      </Link>
                      <p className="mt-1 text-xs text-zinc-600">{project.serviceType}</p>
                    </Td>
                    <Td className="text-zinc-400">{clientName ?? "—"}</Td>
                    <Td>
                      <StatusBadge
                        status={project.status}
                        label={PROJECT_STATUS_LABELS[project.status]}
                      />
                    </Td>
                    <Td>
                      <StatusBadge
                        status={project.paymentStatus}
                        label={PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}
                      />
                    </Td>
                    <Td className="w-48">
                      <ProgressBar
                        value={progress}
                        label={`${projectMilestones.length} milestones`}
                      />
                    </Td>
                    <Td className="text-zinc-400">{formatCurrency(project.budget)}</Td>
                    <Td className="text-zinc-500">{formatDate(project.dueDate)}</Td>
                    <Td>
                      <Link
                        href={`/projects/${project.id}`}
                        className={buttonClass("secondary", "sm")}
                      >
                        Open
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </div>
    </div>
  );
}

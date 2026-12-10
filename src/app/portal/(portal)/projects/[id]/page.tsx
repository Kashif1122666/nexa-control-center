import Link from "next/link";
import { notFound } from "next/navigation";

import { ApiForm } from "@/components/ui/api-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  Field,
  inputClass,
  PageHeader,
  ProgressBar,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatDate, formatRelative } from "@/lib/format";
import { getPortalProject } from "@/lib/portal/service";
import {
  ARTIFACT_KIND_LABELS,
  MILESTONE_LABELS,
  PROJECT_PAYMENT_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/types/domain";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PortalProjectDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireClientUser();

  let data: Awaited<ReturnType<typeof getPortalProject>>;
  try {
    data = await getPortalProject(user.clientId, id);
  } catch {
    notFound();
  }

  const { project, milestones, deliverables, updates, artifacts, progress } = data;

  return (
    <div>
      <PageHeader
        eyebrow="Project"
        title={project.name}
        description={project.description}
        actions={
          <Link href="/portal/projects" className={buttonClass("secondary")}>
            All projects
          </Link>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <StatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
        <StatusBadge
          status={project.paymentStatus}
          label={`Payment: ${PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}`}
        />
        <span>· {project.serviceType}</span>
        <span>· Due {formatDate(project.dueDate)}</span>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Milestones"
              description="When the team delivers a milestone you can approve it or reject it with a note. Only you can approve the finished work."
            />
            <div className="mt-4">
              <ProgressBar value={progress} />
            </div>
            {milestones.length === 0 ? (
              <p className="mt-5 text-sm text-zinc-500">No milestones shared yet.</p>
            ) : (
              <ol className="mt-5 space-y-3">
                {milestones.map((milestone) => (
                  <li
                    key={milestone.id}
                    className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-zinc-200">
                          {milestone.position}. {milestone.title}
                        </p>
                        {milestone.description && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {milestone.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-zinc-600">
                          Due {formatDate(milestone.dueDate)}
                        </p>
                      </div>
                      <StatusBadge
                        status={milestone.status}
                        label={MILESTONE_LABELS[milestone.status]}
                      />
                    </div>

                    {milestone.status === "awaiting_approval" && (
                      <div className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
                        <p className="text-xs text-zinc-500">
                          The team marked this milestone as delivered. Is the work correct?
                        </p>
                        <ApiForm
                          action={`/api/portal/milestones/${milestone.id}/decision`}
                          submitLabel="Approve milestone"
                          successMessage="Milestone approved."
                          variant="success"
                          confirmMessage="Approve this milestone?"
                          className="space-y-2"
                        >
                          <input type="hidden" name="decision" value="approve" />
                          <Field label="Note (optional)">
                            <textarea name="note" rows={2} className={inputClass} />
                          </Field>
                        </ApiForm>
                        <ApiForm
                          action={`/api/portal/milestones/${milestone.id}/decision`}
                          submitLabel="Reject and request changes"
                          successMessage="Milestone rejected."
                          variant="danger"
                          className="space-y-2"
                        >
                          <input type="hidden" name="decision" value="request_revision" />
                          <Field label="What is wrong or missing?">
                            <textarea
                              name="note"
                              rows={3}
                              required
                              minLength={2}
                              className={inputClass}
                            />
                          </Field>
                        </ApiForm>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <CardHeader title="Updates" description="Messages shared with you." />
            {updates.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No updates yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {updates.map((update) => (
                  <li key={update.id}>
                    <p className="text-sm font-medium text-zinc-200">{update.title}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-400">
                      {update.body}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600">
                      {formatRelative(update.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Web pages"
              description="Pages we built for you. Each opens in a new tab."
            />
            {artifacts.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No web pages published yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {artifacts.map((artifact) => (
                  <li key={artifact.id}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm text-zinc-200">{artifact.title}</p>
                      <Badge tone="blue">{ARTIFACT_KIND_LABELS[artifact.kind]}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs">
                      <a
                        href={`/s/${artifact.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-400 hover:text-blue-300"
                      >
                        Open page →
                      </a>
                      <a
                        href={`/api/portal/artifacts/${artifact.id}/download`}
                        className="text-zinc-400 hover:text-zinc-200"
                      >
                        Download HTML
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Deliverables" description="Files shared with you." />
            {deliverables.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">No deliverables shared yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {deliverables.map((deliverable) => (
                  <li key={deliverable.id}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm text-zinc-200">{deliverable.title}</p>
                      <Badge tone="blue">{deliverable.status}</Badge>
                    </div>
                    {deliverable.description && (
                      <p className="mt-1 text-xs text-zinc-500">{deliverable.description}</p>
                    )}
                    {deliverable.fileName || deliverable.fileUrl ? (
                      <a
                        href={
                          deliverable.fileName
                            ? `/api/portal/deliverables/${deliverable.id}/download`
                            : (deliverable.fileUrl ?? "#")
                        }
                        target={deliverable.fileName ? undefined : "_blank"}
                        rel="noreferrer"
                        className="mt-1 inline-block text-xs text-blue-400 hover:text-blue-300"
                      >
                        {deliverable.fileName ? `Download ${deliverable.fileName}` : "Open file"}
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Project details" />
            <dl className="mt-4 space-y-2 text-sm">
              <Row label="Service" value={project.serviceType} />
              <Row label="Status" value={PROJECT_STATUS_LABELS[project.status]} />
              <Row
                label="Payment"
                value={PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}
              />
              <Row label="Start" value={formatDate(project.startDate)} />
              <Row label="Due" value={formatDate(project.dueDate)} />
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-zinc-300">{value}</dd>
    </div>
  );
}

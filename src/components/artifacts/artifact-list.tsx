import Link from "next/link";

import { ApiButton } from "@/components/ui/api-form";
import { Badge } from "@/components/ui/badge";
import { formatRelative } from "@/lib/format";
import {
  ARTIFACT_KIND_LABELS,
  type ArtifactKind,
  type ArtifactStatus,
} from "@/types/domain";

export type ArtifactListItem = {
  id: string;
  title: string;
  slug: string;
  kind: ArtifactKind;
  status: ArtifactStatus;
  createdAt?: Date | string | null;
  taskId?: string | null;
  projectId?: string | null;
  /** Optional second line, e.g. "Northwind Studio · Ava Chen". */
  context?: string | null;
};

/**
 * Internal artifact list shared by the project page and the global web
 * deliverables page. Internal views intentionally include drafts; publishing
 * controls whether a page becomes reachable at /s/<slug>.
 */
export function ArtifactList({
  artifacts,
  emptyMessage = "No web pages yet.",
  previewFirst = false,
  showContext = false,
}: {
  artifacts: ArtifactListItem[];
  emptyMessage?: string;
  previewFirst?: boolean;
  showContext?: boolean;
}) {
  if (artifacts.length === 0) {
    return <p className="mt-4 text-sm text-zinc-500">{emptyMessage}</p>;
  }

  return (
    <ul className="mt-4 space-y-3">
      {artifacts.map((artifact, index) => (
        <li
          key={artifact.id}
          className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-zinc-200">{artifact.title}</p>
              <Badge tone="blue">{ARTIFACT_KIND_LABELS[artifact.kind]}</Badge>
              <Badge tone={artifact.status === "published" ? "green" : "neutral"}>
                {artifact.status}
              </Badge>
            </div>
            {artifact.createdAt && (
              <span className="text-xs text-zinc-600">
                {formatRelative(artifact.createdAt)}
              </span>
            )}
          </div>

          {showContext && artifact.context && (
            <p className="mt-1 text-xs text-zinc-600">{artifact.context}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <a
              href={`/api/artifacts/${artifact.id}/preview`}
              target="_blank"
              rel="noreferrer"
              className="text-blue-400 hover:text-blue-300"
            >
              Open preview
            </a>
            <a
              href={`/api/artifacts/${artifact.id}/preview?download=1`}
              className="text-zinc-400 hover:text-zinc-200"
            >
              Download HTML
            </a>
            {artifact.status === "published" && (
              <a
                href={`/s/${artifact.slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:text-emerald-300"
              >
                Public page
              </a>
            )}
            {artifact.taskId && (
              <Link
                href={`/tasks/${artifact.taskId}`}
                className="text-zinc-400 hover:text-zinc-200"
              >
                Task
              </Link>
            )}
            {artifact.projectId && (
              <Link
                href={`/projects/${artifact.projectId}`}
                className="text-zinc-400 hover:text-zinc-200"
              >
                Project
              </Link>
            )}
            <ApiButton
              action={`/api/artifacts/${artifact.id}/status`}
              body={{
                status: artifact.status === "published" ? "draft" : "published",
              }}
              label={artifact.status === "published" ? "Unpublish" : "Publish"}
              variant={artifact.status === "published" ? "danger" : "success"}
              successMessage={
                artifact.status === "published"
                  ? "Deliverable unpublished."
                  : "Deliverable published."
              }
            />
          </div>

          {previewFirst && index === 0 && (
            <iframe
              title={`Preview of ${artifact.title}`}
              src={`/api/artifacts/${artifact.id}/preview`}
              sandbox=""
              className="mt-3 h-[420px] w-full rounded-lg border border-zinc-800 bg-zinc-950"
            />
          )}
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";

import { ArtifactList } from "@/components/artifacts/artifact-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { listArtifacts } from "@/lib/artifacts/service";

export const dynamic = "force-dynamic";

/**
 * Founder/staff view of every generated web page. Unlike the client portal this
 * includes drafts, so work can be reviewed and published from one place.
 */
export default async function ArtifactsPage() {
  const rows = await listArtifacts();

  const published = rows.filter((row) => row.artifact.status === "published").length;
  const drafts = rows.length - published;

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Web deliverables"
        description="Every generated business card and website across projects. Drafts are internal; publishing exposes an unguessable /s/ link clients can open."
        actions={
          <Link href="/projects" className={buttonClass("primary")}>
            Generate from a project
          </Link>
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge tone="neutral">{rows.length} total</Badge>
        <Badge tone="green">{published} published</Badge>
        <Badge tone="amber">{drafts} draft{drafts === 1 ? "" : "s"}</Badge>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="All pages"
          description="Open a preview, download the standalone HTML, or publish and unpublish in place."
        />
        <ArtifactList
          artifacts={rows.map((row) => ({
            ...row.artifact,
            taskId: row.artifact.taskId,
            projectId: row.artifact.projectId,
            context: [row.clientName, row.projectName].filter(Boolean).join(" · "),
          }))}
          emptyMessage="No web pages generated yet. Open a project or task to create one."
          previewFirst
          showContext
        />
      </Card>
    </div>
  );
}

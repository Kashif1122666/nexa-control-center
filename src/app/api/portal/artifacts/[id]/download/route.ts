import { and, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { projects, webArtifacts } from "@/db/schema";
import { requireApiClient } from "@/lib/auth/guards";
import { artifactHtmlResponse, artifactNotFoundResponse } from "@/lib/artifacts/serve";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Download a published web page as a standalone HTML file. */
export async function GET(_request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const db = await getDb();

    const [artifact] = await db
      .select({ html: webArtifacts.html, slug: webArtifacts.slug })
      .from(webArtifacts)
      .innerJoin(projects, eq(projects.id, webArtifacts.projectId))
      .where(
        and(
          eq(webArtifacts.id, id),
          eq(webArtifacts.status, "published"),
          eq(projects.clientId, actor.clientId),
        ),
      )
      .limit(1);

    if (!artifact) return artifactNotFoundResponse();
    return artifactHtmlResponse(artifact.html, { download: artifact.slug });
  } catch (error) {
    return handleApiError(error);
  }
}

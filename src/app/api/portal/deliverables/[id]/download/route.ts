import { and, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { deliverables, projects } from "@/db/schema";
import { requireApiClient } from "@/lib/auth/guards";
import { fileDownloadResponse } from "@/lib/files/serve";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** A client can only download files from their own visible deliverables. */
export async function GET(_request: Request, context: Context) {
  try {
    const actor = await requireApiClient();
    const { id } = await context.params;
    const db = await getDb();

    const [row] = await db
      .select({ deliverable: deliverables })
      .from(deliverables)
      .innerJoin(projects, eq(projects.id, deliverables.projectId))
      .where(
        and(
          eq(deliverables.id, id),
          eq(deliverables.clientVisible, true),
          eq(projects.clientId, actor.clientId),
        ),
      )
      .limit(1);

    if (!row) {
      return new Response("Deliverable not found.", { status: 404 });
    }

    const deliverable = row.deliverable;
    if (deliverable.fileData) {
      return fileDownloadResponse(deliverable.fileData, {
        filename: deliverable.fileName ?? `${deliverable.title}.bin`,
        mimeType: deliverable.fileMimeType,
      });
    }
    if (deliverable.fileUrl) {
      return Response.redirect(deliverable.fileUrl, 302);
    }
    return new Response("This deliverable has no file.", { status: 404 });
  } catch (error) {
    return handleApiError(error);
  }
}

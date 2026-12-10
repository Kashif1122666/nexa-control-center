import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { deliverables } from "@/db/schema";
import { requireApiInternal } from "@/lib/auth/guards";
import { fileDownloadResponse } from "@/lib/files/serve";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    await requireApiInternal();
    const { id } = await context.params;
    const db = await getDb();
    const [deliverable] = await db
      .select()
      .from(deliverables)
      .where(eq(deliverables.id, id))
      .limit(1);

    if (!deliverable) {
      return new Response("Deliverable not found.", { status: 404 });
    }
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

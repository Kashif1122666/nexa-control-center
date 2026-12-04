import { getArtifact } from "@/lib/artifacts/service";
import {
  artifactHtmlResponse,
  artifactNotFoundResponse,
} from "@/lib/artifacts/serve";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Internal preview: drafts and published artifacts, behind the staff session.
 * Add `?download=1` to receive the page as a standalone HTML file.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireApiInternal();
    const { id } = await params;
    const artifact = await getArtifact(id);
    if (!artifact) return artifactNotFoundResponse();

    const download = new URL(request.url).searchParams.has("download")
      ? artifact.slug
      : undefined;

    return artifactHtmlResponse(artifact.html, { download });
  } catch (error) {
    return handleApiError(error);
  }
}

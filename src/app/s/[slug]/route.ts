import { getPublishedArtifactBySlug } from "@/lib/artifacts/service";
import {
  artifactHtmlResponse,
  artifactNotFoundResponse,
} from "@/lib/artifacts/serve";

export const dynamic = "force-dynamic";

/**
 * Public, unguessable page for a published artifact. Only artifacts explicitly
 * published by staff are reachable; drafts stay behind the internal preview.
 * Add `?download=1` to download the standalone HTML file.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const artifact = await getPublishedArtifactBySlug(slug);
    if (!artifact) return artifactNotFoundResponse();

    const download = new URL(request.url).searchParams.has("download")
      ? artifact.slug
      : undefined;

    return artifactHtmlResponse(artifact.html, { download });
  } catch {
    return artifactNotFoundResponse();
  }
}

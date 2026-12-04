import { createArtifact } from "@/lib/artifacts/service";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { artifactCreateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Generate a real web deliverable (digital business card or one-page website).
 * The model produces a validated spec; the server renders and stores the HTML.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, artifactCreateSchema);
    const created = await createArtifact(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

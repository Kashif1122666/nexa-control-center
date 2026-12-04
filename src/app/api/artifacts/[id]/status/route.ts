import { setArtifactStatus } from "@/lib/artifacts/service";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { artifactStatusSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApiInternal();
    const { id } = await params;
    const input = await readJson(request, artifactStatusSchema);
    const updated = await setArtifactStatus(id, input.status, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

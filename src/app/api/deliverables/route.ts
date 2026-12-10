import { requireApiInternal } from "@/lib/auth/guards";
import { createDeliverable } from "@/lib/projects/service";
import { ApiError, handleApiError, ok } from "@/lib/http";
import { deliverableCreateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Create a deliverable. Accepts either JSON (metadata only, optional URL) or
 * multipart form data with a real file upload.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const contentType = request.headers.get("content-type") ?? "";

    const raw: Record<string, unknown> = {};
    let file: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      for (const [key, value] of form.entries()) {
        if (value instanceof File) {
          if (key === "file" && value.size > 0) file = value;
          continue;
        }
        raw[key] = value;
      }
    } else {
      Object.assign(raw, (await request.json()) as Record<string, unknown>);
    }

    if (raw.clientVisible === "true") raw.clientVisible = true;
    if (raw.clientVisible === "false") raw.clientVisible = false;

    const input = deliverableCreateSchema.parse(raw);

    if (file && file.size > MAX_FILE_BYTES) {
      throw new ApiError(
        413,
        "FILE_TOO_LARGE",
        `The file is too large. The limit is ${MAX_FILE_BYTES / (1024 * 1024)} MB.`,
      );
    }

    const uploaded = file as File | null;
    const fileData = uploaded
      ? new Uint8Array(await uploaded.arrayBuffer())
      : null;

    const created = await createDeliverable(
      {
        ...input,
        fileName: uploaded?.name ?? null,
        fileMimeType: uploaded?.type || (uploaded ? "application/octet-stream" : null),
        fileSize: uploaded?.size ?? null,
        fileData,
      },
      actor,
    );

    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";

function safeFilename(value: string): string {
  const cleaned = value
    .replace(/["\\\r\n]/g, "_")
    .replace(/[^\w.\- ()]+/g, "_")
    .trim()
    .slice(0, 120);
  return cleaned || "download";
}

/** Stream stored bytes back as an attachment. */
export function fileDownloadResponse(
  data: Uint8Array,
  options: { filename: string; mimeType?: string | null },
): NextResponse {
  const body = new Uint8Array(data);
  return new NextResponse(body, {
    headers: {
      "content-type": options.mimeType || "application/octet-stream",
      "content-disposition": `attachment; filename="${safeFilename(options.filename)}"`,
      "content-length": String(body.byteLength),
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}

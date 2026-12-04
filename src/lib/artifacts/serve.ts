import { NextResponse } from "next/server";

function safeFilename(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "artifact"}${base.endsWith(".html") ? "" : ".html"}`;
}

/**
 * Serve generated HTML from an opaque, script-disabled origin.
 *
 * The renderer already escapes all model output and emits no scripts; this header
 * set is defence in depth so even a future renderer bug cannot run code with our
 * cookies or same-origin privileges.
 */
export function artifactHtmlResponse(
  html: string,
  options: { status?: number; download?: string } = {},
): NextResponse {
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "content-security-policy":
      "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
    "cache-control": "no-store",
  };

  if (options.download) {
    headers["content-disposition"] = `attachment; filename="${safeFilename(options.download)}"`;
  }

  return new NextResponse(html, {
    status: options.status ?? 200,
    headers,
  });
}

export function artifactNotFoundResponse(): NextResponse {
  return new NextResponse("Artifact not found.", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

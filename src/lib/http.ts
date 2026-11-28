import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function fail(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message, error.details);
  }

  if (error instanceof ZodError) {
    return fail(422, "VALIDATION_ERROR", "The request data is invalid.", error.issues);
  }

  console.error("[api] unhandled error", error);
  return fail(500, "INTERNAL_ERROR", "An unexpected error occurred.");
}

/**
 * Cookie-authenticated mutating requests must come from the same origin. Browsers
 * send Origin on cross-site POST/PATCH/DELETE, so this blocks classic CSRF.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const host = request.headers.get("host");
  try {
    const originUrl = new URL(origin);
    if (originUrl.host !== host) {
      throw new ApiError(403, "CSRF_REJECTED", "Cross-origin request rejected.");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(403, "CSRF_REJECTED", "Invalid origin header.");
  }
}

export async function readJson<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<T> {
  assertSameOrigin(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "The request data is invalid.", parsed.error.issues);
  }

  return parsed.data;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

export function parsePagination(searchParams: URLSearchParams): {
  page: number;
  pageSize: number;
  offset: number;
} {
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(searchParams.get("pageSize") ?? "25") || 25),
  );

  return { page, pageSize, offset: (page - 1) * pageSize };
}

import { desc, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { approvals } from "@/db/schema";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await requireApiInternal();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const db = await getDb();

    const rows = await db
      .select()
      .from(approvals)
      .where(status ? eq(approvals.status, status as never) : undefined)
      .orderBy(desc(approvals.createdAt))
      .limit(200);

    return ok(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

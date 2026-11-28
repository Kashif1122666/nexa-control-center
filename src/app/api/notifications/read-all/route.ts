import { and, eq, sql } from "drizzle-orm";

import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import { requireApiUser } from "@/lib/auth/guards";
import { assertSameOrigin, handleApiError, ok } from "@/lib/http";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    const db = await getDb();

    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), sql`${notifications.readAt} is null`))
      .returning({ id: notifications.id });

    return ok({ marked: updated.length });
  } catch (error) {
    return handleApiError(error);
  }
}

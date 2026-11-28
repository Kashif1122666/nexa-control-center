import { and, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import { requireApiUser } from "@/lib/auth/guards";
import { ApiError, assertSameOrigin, handleApiError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    const { id } = await context.params;
    const db = await getDb();

    const [updated] = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning({ id: notifications.id });

    if (!updated) {
      throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
    }

    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

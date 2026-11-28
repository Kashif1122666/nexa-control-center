import { desc, ilike, or, eq, and } from "drizzle-orm";

import { getDb } from "@/db/client";
import { agents } from "@/db/schema";
import { requireApiInternal } from "@/lib/auth/guards";
import { recordAudit } from "@/lib/audit";
import { createAgent } from "@/lib/agents/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { agentCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    await requireApiInternal();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status");

    const db = await getDb();
    const conditions = [];

    if (search) {
      conditions.push(
        or(
          ilike(agents.name, `%${search}%`),
          ilike(agents.department, `%${search}%`),
          ilike(agents.role, `%${search}%`),
        ),
      );
    }
    if (status) conditions.push(eq(agents.status, status as never));

    const rows = await db
      .select()
      .from(agents)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(agents.updatedAt));

    return ok(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, agentCreateSchema);
    const created = await createAgent(input, actor);
    await recordAudit({
      actor,
      action: "agent.create",
      entityType: "agent",
      entityId: created.id,
    });
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

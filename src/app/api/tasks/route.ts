import { and, desc, eq, ilike, or } from "drizzle-orm";

import { getDb } from "@/db/client";
import { agents, clients, projects, tasks } from "@/db/schema";
import { requireApiInternal } from "@/lib/auth/guards";
import { handleApiError, ok, readJson } from "@/lib/http";
import { createTask } from "@/lib/tasks/service";
import { taskCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    await requireApiInternal();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const agentId = searchParams.get("agentId");
    const projectId = searchParams.get("projectId");
    const search = searchParams.get("search")?.trim();

    const conditions = [];
    if (status) conditions.push(eq(tasks.status, status as never));
    if (agentId) conditions.push(eq(tasks.assignedAgentId, agentId));
    if (projectId) conditions.push(eq(tasks.projectId, projectId));
    if (search) conditions.push(ilike(tasks.title, `%${search}%`));

    const db = await getDb();
    const rows = await db
      .select({
        task: tasks,
        agentName: agents.name,
        projectName: projects.name,
        clientName: clients.name,
      })
      .from(tasks)
      .leftJoin(agents, eq(agents.id, tasks.assignedAgentId))
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(clients, eq(clients.id, tasks.clientId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(tasks.updatedAt))
      .limit(200);

    return ok(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApiInternal();
    const input = await readJson(request, taskCreateSchema);
    const created = await createTask(input, actor);
    return ok(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

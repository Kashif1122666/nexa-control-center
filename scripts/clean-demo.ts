import { eq, inArray } from "drizzle-orm";

import { createDbHandle } from "@/db/client";
import {
  agentExecutions,
  clients,
  conversations,
  leadActivities,
  leads,
  projects,
  proposals,
  supportTickets,
  taskEvents,
  tasks,
  users,
  webArtifacts,
} from "@/db/schema";

/**
 * Remove the development sample data created by `seedDemoData` (the Northwind
 * Studio client, its project, tasks and the sample lead) without touching real
 * records, agents, workflows or the founder account.
 */
const DEMO_CLIENT_EMAIL = "ops@northwind.example";
const DEMO_PORTAL_EMAIL = "client@nexalabs.local";
const DEMO_LEAD_COMPANY = "Harbor & Field";

async function main(): Promise<void> {
  const handle = await createDbHandle({ seed: false });

  try {
    const db = handle.db;
    const removed = {
      clients: 0,
      projects: 0,
      tasks: 0,
      leads: 0,
      proposals: 0,
      users: 0,
      artifacts: 0,
    };

    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.email, DEMO_CLIENT_EMAIL))
      .limit(1);

    if (client) {
      const projectRows = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.clientId, client.id));
      const projectIds = projectRows.map((row) => row.id);

      const tasksByClient = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.clientId, client.id));
      const tasksByProject =
        projectIds.length > 0
          ? await db
              .select({ id: tasks.id })
              .from(tasks)
              .where(inArray(tasks.projectId, projectIds))
          : [];
      const taskIds = [
        ...new Set([...tasksByClient, ...tasksByProject].map((row) => row.id)),
      ];

      if (taskIds.length > 0) {
        await db.delete(agentExecutions).where(inArray(agentExecutions.taskId, taskIds));
        await db.delete(taskEvents).where(inArray(taskEvents.taskId, taskIds));
        removed.tasks = (
          await db.delete(tasks).where(inArray(tasks.id, taskIds)).returning({ id: tasks.id })
        ).length;
      }

      removed.artifacts = (
        await db
          .delete(webArtifacts)
          .where(eq(webArtifacts.clientId, client.id))
          .returning({ id: webArtifacts.id })
      ).length;

      await db.delete(conversations).where(eq(conversations.clientId, client.id));
      await db.delete(supportTickets).where(eq(supportTickets.clientId, client.id));

      removed.projects = (
        await db
          .delete(projects)
          .where(eq(projects.clientId, client.id))
          .returning({ id: projects.id })
      ).length;
      removed.users = (
        await db.delete(users).where(eq(users.clientId, client.id)).returning({ id: users.id })
      ).length;
      removed.clients = (
        await db.delete(clients).where(eq(clients.id, client.id)).returning({ id: clients.id })
      ).length;
    }

    // In case the client row was removed separately and the portal login remained.
    removed.users += (
      await db.delete(users).where(eq(users.email, DEMO_PORTAL_EMAIL)).returning({ id: users.id })
    ).length;

    const leadRows = await db
      .select({ id: leads.id })
      .from(leads)
      .where(eq(leads.companyName, DEMO_LEAD_COMPANY));
    const leadIds = leadRows.map((row) => row.id);

    if (leadIds.length > 0) {
      removed.proposals = (
        await db
          .delete(proposals)
          .where(inArray(proposals.leadId, leadIds))
          .returning({ id: proposals.id })
      ).length;
      await db.delete(leadActivities).where(inArray(leadActivities.leadId, leadIds));
      removed.leads = (
        await db.delete(leads).where(inArray(leads.id, leadIds)).returning({ id: leads.id })
      ).length;
    }

    const remaining = await handle.query(`select
      (select count(*)::int from clients) as clients,
      (select count(*)::int from projects) as projects,
      (select count(*)::int from tasks) as tasks,
      (select count(*)::int from leads) as leads,
      (select count(*)::int from users) as users`);

    console.info(`[db] demo data removed: ${JSON.stringify(removed)}`);
    console.info(`[db] remaining: ${JSON.stringify(remaining[0])}`);
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error("[db] clean-demo failed", error);
  process.exitCode = 1;
});

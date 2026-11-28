import { asc } from "drizzle-orm";

import AgentManagement from "@/components/agents/agent-management";
import { getDb } from "@/db/client";
import { agents } from "@/db/schema";
import { toAgentView } from "@/lib/agents/view";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const db = await getDb();
  const rows = await db.select().from(agents).orderBy(asc(agents.name));

  return <AgentManagement agents={rows.map(toAgentView)} />;
}

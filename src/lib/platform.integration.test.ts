import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { getDb } from "@/db/client";
import {
  agentExecutions,
  agents,
  auditLogs,
  clients,
  invoices,
  milestones,
  projects,
  tasks,
  users,
  webArtifacts,
} from "@/db/schema";
import { runTask } from "@/lib/agents/execute";
import { getAgent, updateAgent } from "@/lib/agents/service";
import { listArtifacts, listProjectArtifacts } from "@/lib/artifacts/service";
import { computeProjectProgress } from "@/lib/projects/progress";
import {
  getPortalInvoices,
  getPortalOverview,
  getPortalProject,
} from "@/lib/portal/service";

process.env.PGLITE_DATA_DIR = "memory://";
process.env.SEED_DEMO_DATA = "true";
process.env.FOUNDER_PASSWORD = "integration-founder-password";
process.env.DEMO_CLIENT_PASSWORD = "integration-client-password";

type Database = Awaited<ReturnType<typeof getDb>>;
type Founder = typeof users.$inferSelect;
type Client = typeof clients.$inferSelect;

let db: Database;
let founder: Founder;
let demoClient: Client;

beforeAll(async () => {
  db = await getDb();

  const [founderRow] = await db
    .select()
    .from(users)
    .where(eq(users.role, "founder"))
    .limit(1);
  const [clientRow] = await db
    .select()
    .from(clients)
    .where(eq(clients.email, "ops@northwind.example"))
    .limit(1);

  if (!founderRow || !clientRow) {
    throw new Error("Integration database was not seeded as expected.");
  }

  founder = founderRow;
  demoClient = clientRow;
}, 30_000);

describe("agent configuration persistence", () => {
  it("saves editor fields to the database and records an audit entry", async () => {
    const updated = await updateAgent(
      "ai-ceo",
      {
        temperature: 0.65,
        maxRetries: 4,
        capabilities: ["Integration capability"],
        canAccessKnowledge: true,
        canUseExternalTools: false,
        requiresApprovalForExternalActions: true,
      },
      founder,
    );

    expect(updated?.temperature).toBe(0.65);
    expect(updated?.maxRetries).toBe(4);

    const persisted = await getAgent("ai-ceo");
    expect(persisted?.capabilities).toEqual(["Integration capability"]);
    expect(persisted?.requiresApprovalForExternalActions).toBe(true);

    const audits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, "ai-ceo"));
    expect(audits.some((entry) => entry.action === "agent.update")).toBe(true);
  });

  it("rejects an unsupported model provider instead of persisting it", async () => {
    await expect(
      updateAgent("ai-ceo", { modelProvider: "not-a-provider" }, founder),
    ).rejects.toMatchObject({ status: 422, code: "UNKNOWN_PROVIDER" });

    const persisted = await getAgent("ai-ceo");
    expect(persisted?.modelProvider).not.toBe("not-a-provider");
  });
});

describe("client portal scoping", () => {
  it("derives progress only from milestones visible to the client", async () => {
    const visible = await db
      .select()
      .from(milestones)
      .innerJoin(projects, eq(projects.id, milestones.projectId))
      .where(eq(projects.clientId, demoClient.id));
    const visibleRows = visible
      .map((row) => row.milestones)
      .filter((milestone) => milestone.clientVisible);
    const expected = computeProjectProgress(visibleRows);

    const before = await getPortalOverview(demoClient.id);
    const beforeProject = before.projects.find(
      (entry) => entry.project.id === visibleRows[0]?.projectId,
    );
    expect(beforeProject?.progress).toBe(expected);

    const [hidden] = await db
      .insert(milestones)
      .values({
        projectId: visibleRows[0]!.projectId,
        title: "Internal-only milestone",
        position: 99,
        status: "completed",
        clientVisible: false,
        completedAt: new Date(),
      })
      .returning();

    const after = await getPortalOverview(demoClient.id);
    const afterProject = after.projects.find(
      (entry) => entry.project.id === hidden?.projectId,
    );

    expect(afterProject?.progress).toBe(expected);
    expect(
      after.projects.some((entry) => entry.nextMilestone?.id === hidden?.id),
    ).toBe(false);
    expect(
      after.projects.some((entry) => entry.nextMilestone?.title === "Internal-only milestone"),
    ).toBe(false);
  });

  it("hides draft invoices from the portal and its totals", async () => {
    const before = await getPortalOverview(demoClient.id);

    const [draft] = await db
      .insert(invoices)
      .values({
        clientId: demoClient.id,
        number: "INV-DRAFT-INTEGRATION",
        status: "draft",
        subtotal: "999.00",
        total: "999.00",
        currency: "USD",
      })
      .returning();

    const invoicesForClient = await getPortalInvoices(demoClient.id);
    expect(invoicesForClient.some((row) => row.invoice.id === draft?.id)).toBe(false);

    const overview = await getPortalOverview(demoClient.id);
    expect(overview.invoices.some((row) => row.invoice.id === draft?.id)).toBe(false);
    expect(overview.outstanding).toBe(before.outstanding);
  });

  it("refuses to open another client's project", async () => {
    const [otherClient] = await db
      .insert(clients)
      .values({ name: "Other Client", status: "active" })
      .returning();
    const [otherProject] = await db
      .insert(projects)
      .values({
        clientId: otherClient!.id,
        name: "Private project",
        serviceType: "Consulting",
        description: "This project belongs to a different tenant.",
        status: "planning",
      })
      .returning();

    await expect(
      getPortalProject(demoClient.id, otherProject!.id),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("shows only published artifacts that belong to the client's project", async () => {
    const [demoProject] = await db
      .select()
      .from(projects)
      .where(eq(projects.clientId, demoClient.id))
      .limit(1);
    const [otherClient] = await db
      .insert(clients)
      .values({ name: "Artifact Other Client", status: "active" })
      .returning();

    const base = {
      kind: "business_card" as const,
      spec: {} as Record<string, unknown>,
      html: "<!doctype html><html><body>artifact</body></html>",
    };

    await db.insert(webArtifacts).values([
      {
        ...base,
        projectId: demoProject!.id,
        clientId: demoClient.id,
        title: "Published card",
        slug: "published-card-test",
        status: "published",
      },
      {
        ...base,
        projectId: demoProject!.id,
        clientId: demoClient.id,
        title: "Draft card",
        slug: "draft-card-test",
        status: "draft",
      },
      {
        ...base,
        projectId: demoProject!.id,
        clientId: otherClient!.id,
        title: "Other tenant card",
        slug: "other-tenant-card-test",
        status: "published",
      },
    ]);

    const data = await getPortalProject(demoClient.id, demoProject!.id);
    const titles = data.artifacts.map((artifact) => artifact.title);

    expect(titles).toContain("Published card");
    expect(titles).not.toContain("Draft card");
    expect(titles).not.toContain("Other tenant card");
  });

  it("exposes drafts and context to internal artifact listings", async () => {
    const [demoProject] = await db
      .select()
      .from(projects)
      .where(eq(projects.clientId, demoClient.id))
      .limit(1);

    const projectRows = await listProjectArtifacts(demoProject!.id);
    const projectTitles = projectRows.map((row) => row.title);
    expect(projectTitles).toContain("Draft card");
    expect(projectTitles).toContain("Published card");

    const allRows = await listArtifacts();
    const draft = allRows.find((row) => row.artifact.title === "Draft card");
    expect(draft).toBeTruthy();
    expect(draft!.projectName).toBe(demoProject!.name);
    expect(draft!.clientName).toBe(demoClient.name);
  });
});

describe("agent execution failure handling", () => {
  it("records a real failure and never fabricates output when no provider is configured", async () => {
    await db
      .update(agents)
      .set({ modelProvider: null, modelName: null, status: "idle" })
      .where(eq(agents.id, "ai-ceo"));

    const [task] = await db
      .insert(tasks)
      .values({
        title: "Integration execution test",
        description: "This task verifies that an unconfigured provider fails honestly.",
        priority: "low",
        status: "assigned",
        assignedAgentId: "ai-ceo",
        requiresApproval: false,
      })
      .returning();

    await expect(runTask(task!.id, founder)).rejects.toMatchObject({
      status: 502,
      code: "AGENT_EXECUTION_FAILED",
    });

    const [failedTask] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, task!.id))
      .limit(1);
    expect(failedTask?.status).toBe("failed");
    expect(failedTask?.output).toBeNull();

    const [execution] = await db
      .select()
      .from(agentExecutions)
      .where(eq(agentExecutions.taskId, task!.id))
      .limit(1);
    expect(execution?.status).toBe("failed");
    expect(execution?.error).toContain("provider");
    expect(execution?.outputTokens).toBeNull();
  });
});

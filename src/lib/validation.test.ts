import { describe, expect, it } from "vitest";

import {
  agentCreateSchema,
  agentUpdateSchema,
  knowledgeCreateSchema,
  knowledgeUpdateSchema,
  milestoneUpdateSchema,
  projectUpdateSchema,
  taskCreateSchema,
  taskUpdateSchema,
} from "@/lib/validation";

describe("agentUpdateSchema", () => {
  it("parses the shape submitted by the agent profile editor", () => {
    const parsed = agentUpdateSchema.parse({
      name: "AI CEO",
      department: "Management & Operations",
      category: "Operations",
      role: "Company management and coordination",
      description: "Coordinates company operations and supports decisions.",
      systemInstructions: "You coordinate the company.",
      responsibilities: "Coordinate departments\nMonitor performance",
      capabilities: ["Planning", "Delegation"],
      modelProvider: "openai",
      modelName: "gpt-4.1-mini",
      temperature: "0.4",
      maxRetries: "3",
      canAccessKnowledge: true,
      canUseExternalTools: false,
      canAccessClientData: false,
      requiresApprovalForExternalActions: true,
      tools: ["knowledge.search", "tasks.read"],
    });

    expect(parsed.responsibilities).toEqual([
      "Coordinate departments",
      "Monitor performance",
    ]);
    expect(parsed.temperature).toBe(0.4);
    expect(parsed.maxRetries).toBe(3);
    expect(parsed.canUseExternalTools).toBe(false);
  });

  it("does not materialise fields that were omitted from a partial update", () => {
    const parsed = agentUpdateSchema.parse({ temperature: 0.5 });

    expect(parsed).toEqual({ temperature: 0.5 });
    expect("modelProvider" in parsed).toBe(false);
    expect("systemInstructions" in parsed).toBe(false);
  });

  it("treats a cleared system instruction field as an empty string", () => {
    expect(agentUpdateSchema.parse({ systemInstructions: null }).systemInstructions).toBe(
      "",
    );
  });

  it("treats an empty model name as not configured", () => {
    expect(agentUpdateSchema.parse({ modelName: "" }).modelName).toBeNull();
  });

  it("rejects out-of-range temperature and retry values", () => {
    expect(agentUpdateSchema.safeParse({ temperature: 3 }).success).toBe(false);
    expect(agentUpdateSchema.safeParse({ maxRetries: 11 }).success).toBe(false);
    expect(agentUpdateSchema.safeParse({ maxRetries: 1.5 }).success).toBe(false);
  });

  it("rejects unknown providers at the service layer, not by dropping them", () => {
    expect(agentUpdateSchema.parse({ modelProvider: "custom" }).modelProvider).toBe(
      "custom",
    );
  });
});

describe("agentCreateSchema", () => {
  it("requires identity fields and a safe id", () => {
    expect(
      agentCreateSchema.safeParse({
        id: "New Agent",
        name: "New Agent",
        department: "Operations",
        category: "Operations",
        role: "Helper",
        description: "A sufficiently long description.",
      }).success,
    ).toBe(false);

    expect(
      agentCreateSchema.safeParse({
        id: "new-agent",
        name: "New Agent",
        department: "Operations",
        category: "Operations",
        role: "Helper",
        description: "A sufficiently long description.",
      }).success,
    ).toBe(true);
  });
});

describe("taskCreateSchema", () => {
  it("applies safe defaults and normalises optional relations", () => {
    const parsed = taskCreateSchema.parse({
      title: "Write the report",
      description: "Summarise the real metrics.",
      projectId: "",
    });

    expect(parsed.priority).toBe("medium");
    expect(parsed.status).toBe("backlog");
    expect(parsed.projectId).toBeNull();
    expect(parsed.requiresApproval).toBe(false);
  });
});

describe("partial update schemas", () => {
  it("leave omitted task relations untouched", () => {
    const parsed = taskUpdateSchema.parse({ title: "Updated title" });

    expect(parsed).toEqual({ title: "Updated title" });
    expect("projectId" in parsed).toBe(false);
    expect("assignedAgentId" in parsed).toBe(false);
    expect("dueAt" in parsed).toBe(false);
  });

  it("leave omitted knowledge fields untouched", () => {
    const parsed = knowledgeUpdateSchema.parse({ title: "Updated title" });

    expect(parsed).toEqual({ title: "Updated title" });
    expect("scope" in parsed).toBe(false);
    expect("clientId" in parsed).toBe(false);
    expect("tags" in parsed).toBe(false);
  });
});

describe("knowledgeCreateSchema", () => {
  const base = {
    title: "Brand notes",
    category: "Brand",
    content: "Use sentence case in all marketing copy.",
  };

  it("requires a target for scoped knowledge", () => {
    expect(knowledgeCreateSchema.safeParse({ ...base, scope: "client" }).success).toBe(
      false,
    );
    expect(
      knowledgeCreateSchema.safeParse({
        ...base,
        scope: "client",
        clientId: "3f1f4b4e-4a3e-4f4e-8f6e-2f5a3b1c9d7e",
      }).success,
    ).toBe(true);
  });

  it("accepts company-wide knowledge without a target", () => {
    expect(knowledgeCreateSchema.safeParse({ ...base, scope: "company" }).success).toBe(
      true,
    );
  });
});

describe("project and milestone partial updates", () => {
  it("only returns the field being patched", () => {
    expect(projectUpdateSchema.parse({ paymentStatus: "paid" })).toEqual({
      paymentStatus: "paid",
    });
    expect(milestoneUpdateSchema.parse({ status: "awaiting_approval" })).toEqual({
      status: "awaiting_approval",
    });
  });
});

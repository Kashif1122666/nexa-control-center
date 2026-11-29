import { describe, expect, it } from "vitest";

import { evaluateToolAccess, TOOL_CATALOG } from "@/lib/agents/permissions";

const baseAgent = {
  tools: ["knowledge.search"],
  canAccessKnowledge: true,
  canUseExternalTools: false,
};

describe("evaluateToolAccess", () => {
  it("denies tools that were not granted to the agent", () => {
    const decision = evaluateToolAccess(baseAgent, "tasks.read");

    expect(decision.allowed).toBe(false);
    expect(decision.requiresApproval).toBe(false);
  });

  it("denies knowledge search when knowledge access is disabled", () => {
    const decision = evaluateToolAccess(
      { ...baseAgent, canAccessKnowledge: false },
      "knowledge.search",
    );

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toContain("knowledge access");
  });

  it("allows a granted read-only tool when permissions match", () => {
    expect(evaluateToolAccess(baseAgent, "knowledge.search").allowed).toBe(true);
  });

  it("never executes external tools, even when granted", () => {
    const decision = evaluateToolAccess(
      {
        ...baseAgent,
        tools: ["knowledge.search", "email.send"],
        canUseExternalTools: true,
      },
      "email.send",
    );

    expect(decision.allowed).toBe(false);
    expect(decision.requiresApproval).toBe(true);
  });

  it("denies external tools when external access is disabled", () => {
    const decision = evaluateToolAccess(
      { ...baseAgent, tools: ["email.send"] },
      "email.send",
    );

    expect(decision.allowed).toBe(false);
    expect(decision.requiresApproval).toBe(false);
  });

  it("rejects unknown tool identifiers", () => {
    expect(evaluateToolAccess(baseAgent, "shell.execute").allowed).toBe(false);
  });

  it("keeps every catalog entry uniquely identified", () => {
    const ids = TOOL_CATALOG.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

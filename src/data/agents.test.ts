import { describe, expect, it } from "vitest";

import { agents } from "@/data/agents";
import { TOOL_CATALOG } from "@/lib/agents/permissions";
import { AGENT_CATEGORIES } from "@/types/domain";

describe("predefined agent definitions", () => {
  it("contains the thirteen Nexa Labs agents", () => {
    expect(agents).toHaveLength(13);
    expect(new Set(agents.map((agent) => agent.id)).size).toBe(13);
  });

  it("keeps identity and instruction fields complete", () => {
    for (const agent of agents) {
      expect(agent.name.trim().length).toBeGreaterThan(0);
      expect(agent.department.trim().length).toBeGreaterThan(0);
      expect(agent.role.trim().length).toBeGreaterThan(0);
      expect(agent.description.length).toBeGreaterThanOrEqual(10);
      expect(agent.systemInstructions.length).toBeGreaterThan(20);
      expect(agent.responsibilities.length).toBeGreaterThan(0);
      expect(agent.capabilities.length).toBeGreaterThan(0);
    }
  });

  it("uses only known categories and tool identifiers", () => {
    const knownTools = new Set<string>(TOOL_CATALOG.map((tool) => tool.id));

    for (const agent of agents) {
      expect(AGENT_CATEGORIES).toContain(agent.category);
      for (const tool of agent.tools) {
        expect(knownTools.has(tool)).toBe(true);
      }
    }
  });

  it("defaults to the safe permission posture", () => {
    for (const agent of agents) {
      expect(agent.permissions.canUseExternalTools).toBe(false);
      expect(agent.permissions.requiresApprovalForExternalActions).toBe(true);
      expect(agent.permissions.canAccessKnowledge).toBe(true);
    }
  });

  it("starts with no provider credentials bound to an agent", () => {
    for (const agent of agents) {
      expect(agent.configuration.modelProvider).toBeNull();
      expect(agent.configuration.modelName).toBeNull();
      expect(agent.configuration.temperature).toBeGreaterThanOrEqual(0);
      expect(agent.configuration.temperature).toBeLessThanOrEqual(2);
      expect(agent.configuration.maxRetries).toBeGreaterThanOrEqual(0);
    }
  });

  it("includes an explicit human-approval rule in every system prompt", () => {
    for (const agent of agents) {
      expect(agent.systemInstructions.toLowerCase()).toContain("approval");
    }
  });
});

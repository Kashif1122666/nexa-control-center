import type { agents } from "@/db/schema";
import type { AgentDefinition } from "@/types/agent";

export type AgentRecord = typeof agents.$inferSelect;

export type AgentView = AgentDefinition & {
  executionCount?: number;
  successRate?: number | null;
};

/**
 * Map a database row to the public agent shape used by the UI. Dates are
 * serialised to ISO strings so the value can cross the server/client boundary.
 */
export function toAgentView(row: AgentRecord): AgentView {
  return {
    id: row.id,
    name: row.name,
    department: row.department,
    category: row.category,
    role: row.role,
    description: row.description,
    systemInstructions: row.systemInstructions,
    responsibilities: row.responsibilities ?? [],
    capabilities: row.capabilities ?? [],
    status: row.status,
    configuration: {
      modelProvider: row.modelProvider,
      modelName: row.modelName,
      temperature: row.temperature,
      maxRetries: row.maxRetries,
    },
    permissions: {
      canAccessKnowledge: row.canAccessKnowledge,
      canUseExternalTools: row.canUseExternalTools,
      canAccessClientData: row.canAccessClientData,
      requiresApprovalForExternalActions:
        row.requiresApprovalForExternalActions,
    },
    tools: row.tools ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

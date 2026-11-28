import type { AgentCategory, AgentStatus } from "@/types/domain";

export type { AgentCategory, AgentStatus };

/**
 * The authoritative shape of an agent definition.
 *
 * This extends the original control-center model (identity, model configuration
 * and permissions) with the fields required by the execution engine. The
 * database is the source of truth; `src/data/agents.ts` is only the initial seed.
 */
export type AgentDefinition = {
  id: string;
  name: string;
  department: string;
  category: AgentCategory;
  role: string;
  description: string;
  systemInstructions: string;

  responsibilities: string[];
  capabilities: string[];

  status: AgentStatus;

  configuration: {
    modelProvider: string | null;
    modelName: string | null;
    temperature: number;
    maxRetries: number;
  };

  permissions: {
    canAccessKnowledge: boolean;
    canUseExternalTools: boolean;
    canAccessClientData: boolean;
    requiresApprovalForExternalActions: boolean;
  };

  tools: string[];

  createdAt: string;
  updatedAt: string;
};

export type AgentRow = AgentDefinition;

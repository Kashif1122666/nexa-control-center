import type { AgentRecord } from "@/lib/agents/view";

/**
 * Tool catalog. Only read-only internal tools are implemented. External actions
 * are listed so permissions can be evaluated, but they are deliberately not
 * executable: they require an approval and a dedicated integration.
 */
export const TOOL_CATALOG = [
  {
    id: "knowledge.search",
    label: "Search company knowledge",
    kind: "read" as const,
    requiresKnowledge: true,
    description: "Search documents the agent is authorised to read.",
  },
  {
    id: "tasks.read",
    label: "Read tasks",
    kind: "read" as const,
    description: "Read task titles and statuses.",
  },
  {
    id: "projects.read",
    label: "Read projects",
    kind: "read" as const,
    description: "Read project and milestone summaries.",
  },
  {
    id: "leads.read",
    label: "Read leads",
    kind: "read" as const,
    description: "Read lead pipeline information.",
  },
  {
    id: "proposals.read",
    label: "Read proposals",
    kind: "read" as const,
    description: "Read proposal drafts and status.",
  },
  {
    id: "invoices.read",
    label: "Read invoices",
    kind: "read" as const,
    description: "Read invoice and payment status.",
  },
  {
    id: "analytics.read",
    label: "Read analytics",
    kind: "read" as const,
    description: "Read aggregated company metrics.",
  },
  {
    id: "support.read",
    label: "Read support tickets",
    kind: "read" as const,
    description: "Read support tickets for authorised clients.",
  },
  {
    id: "email.send",
    label: "Send external email",
    kind: "external" as const,
    requiresApproval: true,
    description: "Not implemented. Requires approval and an email integration.",
  },
  {
    id: "deploy.production",
    label: "Deploy to production",
    kind: "external" as const,
    requiresApproval: true,
    description: "Not implemented. Requires approval and a deployment integration.",
  },
  {
    id: "payments.execute",
    label: "Execute a payment",
    kind: "external" as const,
    requiresApproval: true,
    description: "Not implemented. Requires approval and a payment provider.",
  },
] as const;

export type ToolId = (typeof TOOL_CATALOG)[number]["id"];

export type ToolDecision = {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
};

export function evaluateToolAccess(
  agent: Pick<
    AgentRecord,
    "tools" | "canAccessKnowledge" | "canUseExternalTools"
  >,
  toolId: string,
): ToolDecision {
  const tool = TOOL_CATALOG.find((entry) => entry.id === toolId);

  if (!tool) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Unknown tool "${toolId}".`,
    };
  }

  if (!agent.tools.includes(tool.id)) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `The agent has not been granted "${tool.label}".`,
    };
  }

  if (tool.kind === "external") {
    if (!agent.canUseExternalTools) {
      return {
        allowed: false,
        requiresApproval: false,
        reason: "The agent does not have external tool access.",
      };
    }
    return {
      allowed: false,
      requiresApproval: true,
      reason: `"${tool.label}" requires human approval and is not implemented.`,
    };
  }

  if ("requiresKnowledge" in tool && tool.requiresKnowledge && !agent.canAccessKnowledge) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: "The agent does not have knowledge access.",
    };
  }

  return {
    allowed: true,
    requiresApproval: false,
    reason: "Allowed.",
  };
}

export function assertToolAccess(
  agent: AgentRecord,
  toolId: string,
): ToolDecision {
  const decision = evaluateToolAccess(agent, toolId);
  if (!decision.allowed) {
    const error = new Error(decision.reason);
    error.name = "ToolPermissionError";
    throw error;
  }
  return decision;
}

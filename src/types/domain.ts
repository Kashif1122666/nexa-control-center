/**
 * Shared domain vocabulary.
 *
 * These unions are used by the database schema, validation schemas, services and
 * UI. Keeping them in one place prevents the dashboard and the client portal from
 * drifting apart.
 */

export const USER_ROLES = ["founder", "staff", "client"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const AGENT_STATUSES = [
  "planned",
  "inactive",
  "idle",
  "working",
  "paused",
  "error",
] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const AGENT_CATEGORIES = [
  "Operations",
  "Growth",
  "Development",
  "Creative",
  "Quality",
  "Support",
] as const;
export type AgentCategory = (typeof AGENT_CATEGORIES)[number];

export const TASK_STATUSES = [
  "backlog",
  "pending",
  "assigned",
  "running",
  "awaiting_approval",
  "completed",
  "failed",
  "cancelled",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const LEAD_STATUSES = [
  "new",
  "researching",
  "qualified",
  "contacted",
  "responded",
  "meeting_scheduled",
  "proposal_sent",
  "negotiation",
  "won",
  "lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const PROPOSAL_STATUSES = [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const PROJECT_STATUSES = [
  "planning",
  "in_progress",
  "awaiting_client",
  "on_hold",
  "completed",
  "cancelled",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const MILESTONE_STATUSES = [
  "pending",
  "in_progress",
  "awaiting_approval",
  "approved",
  "completed",
  "blocked",
] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

/**
 * Statuses the delivery team may set. Approval and rejection of delivered work
 * belong to the client, never to the founder or staff.
 */
export const INTERNAL_MILESTONE_STATUSES = [
  "pending",
  "in_progress",
  "awaiting_approval",
  "blocked",
] as const;

/**
 * Payment is deliberately simple: a project is either paid or not paid.
 * There is no partial payment, pre-payment or payment gateway.
 */
export const PROJECT_PAYMENT_STATUSES = ["unpaid", "paid"] as const;
export type ProjectPaymentStatus = (typeof PROJECT_PAYMENT_STATUSES)[number];

export const TICKET_STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "closed",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_TYPES = [
  "task",
  "milestone",
  "deliverable",
  "deployment",
  "external_message",
  "financial",
] as const;
export type ApprovalType = (typeof APPROVAL_TYPES)[number];

export const KNOWLEDGE_SCOPES = [
  "company",
  "department",
  "agent",
  "client",
  "project",
] as const;
export type KnowledgeScope = (typeof KNOWLEDGE_SCOPES)[number];

export const EXECUTION_STATUSES = ["running", "succeeded", "failed"] as const;
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number];

export const ARTIFACT_KINDS = ["business_card", "website"] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const ARTIFACT_STATUSES = ["draft", "published"] as const;
export type ArtifactStatus = (typeof ARTIFACT_STATUSES)[number];

export const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  business_card: "Digital business card",
  website: "Website",
};

export const WORKFLOW_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
] as const;
export type WorkflowRunStatus = (typeof WORKFLOW_RUN_STATUSES)[number];

export const MILESTONE_LABELS: Record<MilestoneStatus, string> = {
  pending: "Pending",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  approved: "Approved",
  completed: "Completed",
  blocked: "Blocked",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: "Backlog",
  pending: "Pending",
  assigned: "Assigned",
  running: "Running",
  awaiting_approval: "Awaiting approval",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  researching: "Researching",
  qualified: "Qualified",
  contacted: "Contacted",
  responded: "Responded",
  meeting_scheduled: "Meeting scheduled",
  proposal_sent: "Proposal sent",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planning",
  in_progress: "In progress",
  awaiting_client: "Awaiting client",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PROJECT_PAYMENT_STATUS_LABELS: Record<ProjectPaymentStatus, string> = {
  unpaid: "Not paid",
  paid: "Paid",
};

/**
 * Allowed task state transitions. Used by the task service and covered by tests
 * so an agent can never move a task into an impossible state.
 */
export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  backlog: ["pending", "assigned", "cancelled"],
  pending: ["assigned", "cancelled"],
  assigned: ["running", "pending", "cancelled"],
  running: ["completed", "failed", "awaiting_approval", "cancelled"],
  awaiting_approval: ["assigned", "running", "cancelled", "failed"],
  completed: [],
  failed: ["pending", "assigned", "cancelled"],
  cancelled: [],
};

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

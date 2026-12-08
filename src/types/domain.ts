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

export const INVOICE_STATUSES = [
  "draft",
  "sent",
  "partially_paid",
  "paid",
  "overdue",
  "void",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/**
 * Manual invoice statuses an internal user may set directly. `partially_paid`
 * and `paid` are derived from recorded payments and can never be set by hand.
 */
export const MANUAL_INVOICE_STATUSES = ["draft", "sent", "overdue", "void"] as const;
export type ManualInvoiceStatus = (typeof MANUAL_INVOICE_STATUSES)[number];

export const INVOICE_KINDS = ["standard", "advance", "milestone", "project"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];

export const PAYMENT_STATUSES = ["received", "reversed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BILLING_ARRANGEMENT_STATUSES = [
  "draft",
  "method_requested",
  "client_responded",
  "agreed",
  "closed",
  "cancelled",
] as const;
export type BillingArrangementStatus = (typeof BILLING_ARRANGEMENT_STATUSES)[number];

export const BILLING_MESSAGE_VISIBILITIES = ["internal", "client"] as const;
export type BillingMessageVisibility = (typeof BILLING_MESSAGE_VISIBILITIES)[number];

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

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Draft",
  sent: "Pending",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  void: "Cancelled",
};

export const INVOICE_KIND_LABELS: Record<InvoiceKind, string> = {
  standard: "Standard invoice",
  advance: "Advance payment",
  milestone: "Milestone billing",
  project: "Whole project",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  received: "Received",
  reversed: "Reversed",
};

export const BILLING_ARRANGEMENT_STATUS_LABELS: Record<BillingArrangementStatus, string> = {
  draft: "Draft",
  method_requested: "Method requested",
  client_responded: "Client responded",
  agreed: "Agreed",
  closed: "Closed",
  cancelled: "Cancelled",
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

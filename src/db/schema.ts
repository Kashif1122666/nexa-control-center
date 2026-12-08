import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type {
  AgentCategory,
  AgentStatus,
  ApprovalStatus,
  ApprovalType,
  ArtifactKind,
  ArtifactStatus,
  BillingArrangementStatus,
  BillingMessageVisibility,
  ExecutionStatus,
  InvoiceKind,
  InvoiceStatus,
  KnowledgeScope,
  LeadStatus,
  MilestoneStatus,
  PaymentStatus,
  ProjectStatus,
  ProposalStatus,
  TaskPriority,
  TaskStatus,
  TicketStatus,
  UserRole,
  WorkflowRunStatus,
} from "@/types/domain";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
};

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    industry: text("industry"),
    website: text("website"),
    status: text("status").$type<"active" | "prospect" | "archived">().default("active").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => [index("clients_name_idx").on(table.name)],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<UserRole>().default("staff").notNull(),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "cascade",
    }),
    isActive: boolean("is_active").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_email_unique").on(sql`lower(${table.email})`),
    index("users_client_idx").on(table.clientId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_idx").on(table.userId),
  ],
);

export const agents = pgTable(
  "agents",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    department: text("department").notNull(),
    category: text("category").$type<AgentCategory>().notNull(),
    role: text("role").notNull(),
    description: text("description").notNull(),
    systemInstructions: text("system_instructions").default("").notNull(),
    responsibilities: jsonb("responsibilities")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    capabilities: jsonb("capabilities")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    status: text("status").$type<AgentStatus>().default("planned").notNull(),
    modelProvider: text("model_provider"),
    modelName: text("model_name"),
    temperature: real("temperature").default(0.3).notNull(),
    maxRetries: integer("max_retries").default(2).notNull(),
    canAccessKnowledge: boolean("can_access_knowledge").default(true).notNull(),
    canUseExternalTools: boolean("can_use_external_tools").default(false).notNull(),
    canAccessClientData: boolean("can_access_client_data").default(false).notNull(),
    requiresApprovalForExternalActions: boolean("requires_approval_for_external_actions")
      .default(true)
      .notNull(),
    tools: jsonb("tools").$type<string[]>().default(sql`'[]'::jsonb`).notNull(),
    ...timestamps,
  },
  (table) => [
    index("agents_department_idx").on(table.department),
    index("agents_status_idx").on(table.status),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    priority: text("priority").$type<TaskPriority>().default("medium").notNull(),
    status: text("status").$type<TaskStatus>().default("backlog").notNull(),
    assignedAgentId: text("assigned_agent_id").references(() => agents.id, {
      onDelete: "set null",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "set null",
    }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    input: jsonb("input").$type<Record<string, unknown>>(),
    output: jsonb("output").$type<Record<string, unknown>>(),
    requiresApproval: boolean("requires_approval").default(false).notNull(),
    approvalStatus: text("approval_status")
      .$type<"not_required" | ApprovalStatus>()
      .default("not_required")
      .notNull(),
    retryCount: integer("retry_count").default(0).notNull(),
    failureReason: text("failure_reason"),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("tasks_status_idx").on(table.status),
    index("tasks_agent_idx").on(table.assignedAgentId),
    index("tasks_project_idx").on(table.projectId),
    index("tasks_client_idx").on(table.clientId),
  ],
);

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    dependsOnTaskId: uuid("depends_on_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.dependsOnTaskId] })],
);

export const taskEvents = pgTable(
  "task_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    message: text("message").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("task_events_task_idx").on(table.taskId)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    serviceType: text("service_type").notNull(),
    description: text("description").notNull(),
    requirements: text("requirements"),
    status: text("status").$type<ProjectStatus>().default("planning").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    budget: numeric("budget", { precision: 12, scale: 2 }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("projects_client_idx").on(table.clientId),
    index("projects_status_idx").on(table.status),
  ],
);

export const projectAgents = pgTable(
  "project_agents",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.agentId] })],
);

export const milestones = pgTable(
  "milestones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    position: integer("position").default(0).notNull(),
    status: text("status").$type<MilestoneStatus>().default("pending").notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    clientVisible: boolean("client_visible").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    index("milestones_project_idx").on(table.projectId),
    index("milestones_status_idx").on(table.status),
  ],
);

export const deliverables = pgTable(
  "deliverables",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    fileUrl: text("file_url"),
    status: text("status").default("draft").notNull(),
    clientVisible: boolean("client_visible").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("deliverables_project_idx").on(table.projectId)],
);

export const webArtifacts = pgTable(
  "web_artifacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "set null",
    }),
    kind: text("kind").$type<ArtifactKind>().notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    status: text("status").$type<ArtifactStatus>().default("draft").notNull(),
    spec: jsonb("spec").$type<Record<string, unknown>>().notNull(),
    html: text("html").notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("web_artifacts_slug_unique").on(table.slug),
    index("web_artifacts_task_idx").on(table.taskId),
    index("web_artifacts_project_idx").on(table.projectId),
    index("web_artifacts_client_idx").on(table.clientId),
  ],
);

export const projectUpdates = pgTable(
  "project_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    clientVisible: boolean("client_visible").default(true).notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("project_updates_project_idx").on(table.projectId)],
);

export const approvals = pgTable(
  "approvals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, {
      onDelete: "cascade",
    }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    type: text("type").$type<ApprovalType>().notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").$type<ApprovalStatus>().default("pending").notNull(),
    requestedById: uuid("requested_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedById: uuid("decided_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [
    index("approvals_status_idx").on(table.status),
    index("approvals_project_idx").on(table.projectId),
  ],
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyName: text("company_name").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    industry: text("industry"),
    website: text("website"),
    source: text("source"),
    status: text("status").$type<LeadStatus>().default("new").notNull(),
    notes: text("notes"),
    estimatedValue: numeric("estimated_value", { precision: 12, scale: 2 }),
    assignedAgentId: text("assigned_agent_id").references(() => agents.id, {
      onDelete: "set null",
    }),
    followUpAt: timestamp("follow_up_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("leads_status_idx").on(table.status),
    index("leads_follow_up_idx").on(table.followUpAt),
  ],
);

export const leadActivities = pgTable(
  "lead_activities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    note: text("note").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("lead_activities_lead_idx").on(table.leadId)],
);

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    scope: text("scope").notNull(),
    deliverables: jsonb("deliverables")
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").default("USD").notNull(),
    timeline: text("timeline"),
    status: text("status").$type<ProposalStatus>().default("draft").notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("proposals_status_idx").on(table.status)],
);

export const agentExecutions = pgTable(
  "agent_executions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    status: text("status").$type<ExecutionStatus>().default("running").notNull(),
    provider: text("provider"),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }),
    latencyMs: integer("latency_ms"),
    error: text("error"),
    requestMeta: jsonb("request_meta").$type<Record<string, unknown>>(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("agent_executions_agent_idx").on(table.agentId),
    index("agent_executions_status_idx").on(table.status),
    index("agent_executions_started_idx").on(table.startedAt),
  ],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    subject: text("subject").notNull(),
    status: text("status").default("open").notNull(),
    ...timestamps,
  },
  (table) => [index("conversations_client_idx").on(table.clientId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderRole: text("sender_role").$type<"client" | "nexa">().notNull(),
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("messages_conversation_idx").on(table.conversationId)],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    description: text("description").notNull(),
    status: text("status").$type<TicketStatus>().default("open").notNull(),
    priority: text("priority").$type<TaskPriority>().default("medium").notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("support_tickets_client_idx").on(table.clientId)],
);

export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    scope: text("scope").$type<KnowledgeScope>().default("company").notNull(),
    department: text("department"),
    agentId: text("agent_id").references(() => agents.id, {
      onDelete: "cascade",
    }),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "cascade",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    content: text("content").notNull(),
    tags: jsonb("tags").$type<string[]>().default(sql`'[]'::jsonb`).notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("knowledge_scope_idx").on(table.scope),
    index("knowledge_client_idx").on(table.clientId),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, {
      onDelete: "set null",
    }),
    number: text("number").notNull(),
    status: text("status").$type<InvoiceStatus>().default("draft").notNull(),
    kind: text("kind").$type<InvoiceKind>().default("standard").notNull(),
    issueDate: timestamp("issue_date", { withTimezone: true }).defaultNow().notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }),
    description: text("description"),
    paymentTerms: text("payment_terms"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).default("0").notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).default("0").notNull(),
    tax: numeric("tax", { precision: 12, scale: 2 }).default("0").notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).default("0").notNull(),
    currency: text("currency").default("USD").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("invoices_number_unique").on(table.number),
    index("invoices_client_idx").on(table.clientId),
    index("invoices_status_idx").on(table.status),
    index("invoices_milestone_idx").on(table.milestoneId),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 2 }).default("1").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [index("invoice_items_invoice_idx").on(table.invoiceId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").default("USD").notNull(),
    method: text("method").notNull(),
    reference: text("reference"),
    status: text("status").$type<PaymentStatus>().default("received").notNull(),
    notes: text("notes"),
    clientDescription: text("client_description"),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    recordedById: uuid("recorded_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reversedById: uuid("reversed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
    reversalReason: text("reversal_reason"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("payments_invoice_idx").on(table.invoiceId),
    index("payments_status_idx").on(table.status),
    index("payments_paid_at_idx").on(table.paidAt),
    uniqueIndex("payments_invoice_idempotency_unique")
      .on(table.invoiceId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
  ],
);

/**
 * Manually configured payment options offered to clients (bank transfer,
 * cash, …). No card numbers, bank credentials or gateway tokens are stored here
 * — only a human-readable name and instructions.
 */
export const paymentMethods = pgTable(
  "payment_methods",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    instructions: text("instructions"),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("payment_methods_name_unique").on(sql`lower(${table.name})`),
    index("payment_methods_active_idx").on(table.isActive),
  ],
);

/**
 * A payment arrangement is the negotiated record around (or before) an
 * invoice: agreed amount, currency, terms, due date and the method the client
 * selected. It is deliberately separate from `payments`; selecting a method
 * never records money.
 */
export const billingArrangements = pgTable(
  "billing_arrangements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, {
      onDelete: "set null",
    }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    status: text("status")
      .$type<BillingArrangementStatus>()
      .default("draft")
      .notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }),
    currency: text("currency").default("USD").notNull(),
    paymentTerms: text("payment_terms"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    /** Snapshot of the methods offered when the client was asked. */
    offeredMethods: jsonb("offered_methods")
      .$type<Array<{ id: string; name: string; instructions?: string | null }>>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    selectedMethodId: uuid("selected_method_id").references(() => paymentMethods.id, {
      onDelete: "set null",
    }),
    selectedMethodLabel: text("selected_method_label"),
    clientResponse: text("client_response"),
    internalNotes: text("internal_notes"),
    agreedAt: timestamp("agreed_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("billing_arrangements_client_idx").on(table.clientId),
    index("billing_arrangements_invoice_idx").on(table.invoiceId),
    index("billing_arrangements_project_idx").on(table.projectId),
    index("billing_arrangements_status_idx").on(table.status),
  ],
);

export const billingMessages = pgTable(
  "billing_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    arrangementId: uuid("arrangement_id")
      .notNull()
      .references(() => billingArrangements.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    authorRole: text("author_role").$type<"internal" | "client">().notNull(),
    visibility: text("visibility")
      .$type<BillingMessageVisibility>()
      .default("client")
      .notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("billing_messages_arrangement_idx").on(table.arrangementId)],
);

/**
 * Immutable billing timeline. Client-visible events never contain internal
 * notes; `previousValues`/`newValues` hold the fields that actually changed.
 */
export const billingEvents = pgTable(
  "billing_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, {
      onDelete: "set null",
    }),
    paymentId: uuid("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    arrangementId: uuid("arrangement_id").references(() => billingArrangements.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: text("actor_role"),
    previousValues: jsonb("previous_values").$type<Record<string, unknown>>(),
    newValues: jsonb("new_values").$type<Record<string, unknown>>(),
    note: text("note"),
    clientVisible: boolean("client_visible").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("billing_events_client_idx").on(table.clientId),
    index("billing_events_invoice_idx").on(table.invoiceId),
    index("billing_events_arrangement_idx").on(table.arrangementId),
    index("billing_events_created_idx").on(table.createdAt),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    incurredAt: timestamp("incurred_at", { withTimezone: true }).defaultNow().notNull(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("expenses_incurred_idx").on(table.incurredAt)],
);

export const workflows = pgTable("workflows", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  trigger: text("trigger").default("manual").notNull(),
  schedule: text("schedule"),
  enabled: boolean("enabled").default(true).notNull(),
  ...timestamps,
});

export const workflowRuns = pgTable(
  "workflow_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowId: text("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    status: text("status").$type<WorkflowRunStatus>().default("running").notNull(),
    trigger: text("trigger").default("manual").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>(),
    output: jsonb("output").$type<Record<string, unknown>>(),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
  },
  (table) => [
    index("workflow_runs_workflow_idx").on(table.workflowId),
    index("workflow_runs_status_idx").on(table.status),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_created_idx").on(table.createdAt),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("notifications_user_idx").on(table.userId)],
);

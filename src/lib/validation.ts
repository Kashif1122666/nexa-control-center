import { z } from "zod";

import {
  AGENT_CATEGORIES,
  AGENT_STATUSES,
  APPROVAL_STATUSES,
  ARTIFACT_KINDS,
  BILLING_ARRANGEMENT_STATUSES,
  BILLING_MESSAGE_VISIBILITIES,
  INVOICE_KINDS,
  KNOWLEDGE_SCOPES,
  LEAD_STATUSES,
  MANUAL_INVOICE_STATUSES,
  MILESTONE_STATUSES,
  PROJECT_STATUSES,
  PROPOSAL_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TICKET_STATUSES,
} from "@/types/domain";

const trimmed = z.string().trim();

const nullableString = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const result = value.trim();
    return result === "" ? null : result;
  })
  .optional();

const optionalEmail = z
  .union([z.string().email(), z.literal(""), z.null()])
  .transform((value) => (typeof value === "string" && value.trim() ? value.trim() : null))
  .optional();

const optionalUrl = z
  .union([z.string().url(), z.literal(""), z.null()])
  .transform((value) => (typeof value === "string" && value.trim() ? value.trim() : null))
  .optional();

const optionalDate = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (typeof value !== "string" || !value.trim()) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  })
  .optional();

const stringList = z
  .union([z.array(z.string()), z.string(), z.null()])
  .transform((value) => {
    if (Array.isArray(value)) {
      return value.map((item) => item.trim()).filter(Boolean);
    }
    if (typeof value === "string") {
      return value
        .split(/\r?\n|,/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [];
  })
  .optional();

const optionalUuid = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .transform((value) => (typeof value === "string" && value ? value : null))
  .optional();

const currencyCode = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code"));

export const agentUpdateSchema = z.object({
  name: trimmed.min(2).max(120).optional(),
  department: trimmed.min(2).max(120).optional(),
  category: z.enum(AGENT_CATEGORIES).optional(),
  role: trimmed.min(2).max(200).optional(),
  description: trimmed.min(10).max(4000).optional(),
  systemInstructions: z
    .union([z.string().max(20000), z.null()])
    .transform((value) => value ?? "")
    .optional(),
  responsibilities: stringList,
  capabilities: stringList,
  tools: stringList,
  status: z.enum(AGENT_STATUSES).optional(),
  modelProvider: nullableString,
  modelName: nullableString,
  temperature: z.coerce.number().min(0).max(2).optional(),
  maxRetries: z.coerce.number().int().min(0).max(10).optional(),
  canAccessKnowledge: z.boolean().optional(),
  canUseExternalTools: z.boolean().optional(),
  canAccessClientData: z.boolean().optional(),
  requiresApprovalForExternalActions: z.boolean().optional(),
});

export const agentCreateSchema = agentUpdateSchema.extend({
  id: trimmed
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and dashes")
    .optional(),
  name: trimmed.min(2).max(120),
  department: trimmed.min(2).max(120),
  category: z.enum(AGENT_CATEGORIES),
  role: trimmed.min(2).max(200),
  description: trimmed.min(10).max(4000),
});

export const agentStatusSchema = z.object({
  status: z.enum(AGENT_STATUSES),
});

/**
 * Diagnostic probe for a configured provider. Both fields are optional: with no
 * provider the server checks whichever provider it would use by default.
 */
export const aiProviderCheckSchema = z.object({
  provider: trimmed.min(1).max(60).optional(),
  model: trimmed.max(200).optional(),
});

export const artifactCreateSchema = z.object({
  kind: z.enum(ARTIFACT_KINDS),
  title: trimmed.min(2).max(140),
  brief: trimmed.min(10).max(8000),
  taskId: optionalUuid,
  projectId: optionalUuid,
  clientId: optionalUuid,
  provider: trimmed.min(1).max(60).optional(),
  model: trimmed.min(1).max(200).optional(),
});

export const artifactStatusSchema = z.object({
  status: z.enum(["draft", "published"]),
});

export const taskCreateSchema = z.object({
  title: trimmed.min(3).max(200),
  description: trimmed.min(5).max(10000),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  status: z.enum(TASK_STATUSES).default("backlog"),
  assignedAgentId: nullableString,
  projectId: optionalUuid,
  clientId: optionalUuid,
  dueAt: optionalDate,
  requiresApproval: z.boolean().default(false),
  input: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const taskUpdateSchema = z.object({
  title: trimmed.min(3).max(200).optional(),
  description: trimmed.min(5).max(10000).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  assignedAgentId: nullableString,
  dueAt: optionalDate,
  requiresApproval: z.boolean().optional(),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(2000).optional().nullable(),
});

export const clientCreateSchema = z.object({
  name: trimmed.min(2).max(200),
  contactName: nullableString,
  email: optionalEmail,
  phone: nullableString,
  industry: nullableString,
  website: optionalUrl,
  status: z.enum(["active", "prospect", "archived"]).default("active"),
  notes: nullableString,
  portalEmail: optionalEmail,
  portalPassword: z
    .union([z.string().min(8).max(200), z.literal(""), z.null()])
    .optional()
    .transform((value) => (typeof value === "string" && value ? value : null)),
});

export const clientUpdateSchema = clientCreateSchema.partial();

export const leadCreateSchema = z.object({
  companyName: trimmed.min(2).max(200),
  contactName: nullableString,
  email: optionalEmail,
  phone: nullableString,
  industry: nullableString,
  website: optionalUrl,
  source: nullableString,
  status: z.enum(LEAD_STATUSES).default("new"),
  notes: nullableString,
  estimatedValue: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  assignedAgentId: nullableString,
  followUpAt: optionalDate,
});

export const leadUpdateSchema = leadCreateSchema.partial();

export const leadActivitySchema = z.object({
  type: trimmed.min(1).max(40).default("note"),
  note: trimmed.min(2).max(4000),
});

export const proposalCreateSchema = z.object({
  leadId: optionalUuid,
  clientId: optionalUuid,
  title: trimmed.min(3).max(200),
  scope: trimmed.min(10).max(10000),
  deliverables: stringList,
  price: z.coerce.number().min(0).max(100_000_000),
  currency: trimmed.length(3).default("USD"),
  timeline: nullableString,
  status: z.enum(PROPOSAL_STATUSES).default("draft"),
  validUntil: optionalDate,
});

export const projectCreateSchema = z.object({
  clientId: z.string().uuid(),
  name: trimmed.min(3).max(200),
  serviceType: trimmed.min(2).max(120),
  description: trimmed.min(10).max(10000),
  requirements: nullableString,
  status: z.enum(PROJECT_STATUSES).default("planning"),
  startDate: optionalDate,
  dueDate: optionalDate,
  budget: z.coerce.number().min(0).max(1_000_000_000).nullable().optional(),
  agentIds: stringList,
});

export const projectUpdateSchema = projectCreateSchema.partial().omit({ clientId: true });

export const milestoneCreateSchema = z.object({
  projectId: z.string().uuid(),
  title: trimmed.min(2).max(200),
  description: nullableString,
  position: z.coerce.number().int().min(0).max(1000).default(0),
  status: z.enum(MILESTONE_STATUSES).default("pending"),
  dueDate: optionalDate,
  clientVisible: z.boolean().default(true),
});

export const milestoneUpdateSchema = milestoneCreateSchema.partial().omit({ projectId: true });

export const milestoneDecisionSchema = z.object({
  decision: z.enum(["approve", "request_revision"]),
  note: z.string().max(4000).optional().nullable(),
});

export const projectUpdatePostSchema = z.object({
  title: trimmed.min(3).max(200),
  body: trimmed.min(5).max(10000),
  clientVisible: z.boolean().default(true),
});

export const deliverableCreateSchema = z.object({
  projectId: z.string().uuid(),
  milestoneId: optionalUuid,
  title: trimmed.min(2).max(200),
  description: nullableString,
  fileUrl: optionalUrl,
  status: z.enum(["draft", "review", "approved", "delivered"]).default("draft"),
  clientVisible: z.boolean().default(true),
});

export const invoiceItemSchema = z.object({
  description: trimmed.min(2).max(500),
  quantity: z.coerce.number().positive().max(10000),
  unitPrice: z.coerce.number().min(0).max(1_000_000_000),
});

export const invoiceCreateSchema = z
  .object({
    clientId: z.string().uuid(),
    projectId: optionalUuid,
    milestoneId: optionalUuid,
    number: nullableString,
    status: z.enum(["draft", "sent"]).default("draft"),
    kind: z.enum(INVOICE_KINDS).default("standard"),
    issueDate: optionalDate,
    dueDate: optionalDate,
    description: nullableString,
    paymentTerms: nullableString,
    tax: z.coerce.number().min(0).max(1_000_000_000).default(0),
    discount: z.coerce.number().min(0).max(1_000_000_000).default(0),
    currency: currencyCode.default("USD"),
    notes: nullableString,
    items: z.array(invoiceItemSchema).min(1).max(100).optional(),
    // Legacy single-line fields kept so older callers keep working.
    itemDescription: trimmed.min(2).max(500).optional(),
    itemQuantity: z.coerce.number().positive().max(10000).optional(),
    itemUnitPrice: z.coerce.number().min(0).max(1_000_000_000).optional(),
  })
  .transform((value) => {
    const items = value.items?.length
      ? value.items
      : value.itemDescription && value.itemUnitPrice !== undefined
        ? [
            {
              description: value.itemDescription,
              quantity: value.itemQuantity ?? 1,
              unitPrice: value.itemUnitPrice,
            },
          ]
        : [];
    return { ...value, items };
  })
  .refine((value) => value.items.length > 0, {
    message: "At least one line item is required.",
    path: ["items"],
  });

export const invoiceUpdateSchema = z.object({
  status: z
    .union([z.enum(MANUAL_INVOICE_STATUSES), z.literal(""), z.null()])
    .transform((value) => (value === "" || value === null ? undefined : value))
    .optional(),
  dueDate: optionalDate,
  description: nullableString,
  paymentTerms: nullableString,
  notes: nullableString,
});

export const paymentCreateSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1_000_000_000),
  currency: currencyCode.optional(),
  method: trimmed.min(2).max(80),
  reference: nullableString,
  paidAt: optionalDate,
  notes: nullableString,
  clientDescription: nullableString,
  idempotencyKey: nullableString,
});

export const paymentReverseSchema = z.object({
  reason: trimmed.min(3).max(500),
});

export const paymentMethodCreateSchema = z.object({
  name: trimmed.min(2).max(80),
  instructions: nullableString,
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
});

export const paymentMethodUpdateSchema = z.object({
  name: trimmed.min(2).max(80).optional(),
  instructions: nullableString,
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

export const arrangementCreateSchema = z.object({
  clientId: z.string().uuid(),
  projectId: optionalUuid,
  invoiceId: optionalUuid,
  milestoneId: optionalUuid,
  title: trimmed.min(3).max(200),
  amount: z.coerce.number().min(0).max(1_000_000_000).nullable().optional(),
  currency: currencyCode.default("USD"),
  paymentTerms: nullableString,
  dueDate: optionalDate,
  internalNotes: nullableString,
  offeredMethodIds: z.array(z.string().uuid()).max(50).default([]),
});

export const arrangementUpdateSchema = z.object({
  title: trimmed.min(3).max(200).optional(),
  amount: z.coerce.number().min(0).max(1_000_000_000).nullable().optional(),
  currency: currencyCode.optional(),
  paymentTerms: nullableString,
  dueDate: optionalDate,
  internalNotes: nullableString,
  selectedMethodId: optionalUuid,
  selectedMethodLabel: nullableString,
  clientResponse: nullableString,
  offeredMethodIds: z.array(z.string().uuid()).max(50).optional(),
  status: z
    .union([z.enum(BILLING_ARRANGEMENT_STATUSES), z.literal(""), z.null()])
    .transform((value) => (value === "" || value === null ? undefined : value))
    .optional(),
});

export const arrangementRequestSchema = z.object({
  offeredMethodIds: z.array(z.string().uuid()).max(50).default([]),
  message: nullableString,
});

export const arrangementMessageSchema = z.object({
  body: trimmed.min(1).max(5000),
  visibility: z.enum(BILLING_MESSAGE_VISIBILITIES).default("client"),
});

export const portalArrangementResponseSchema = z
  .object({
    selectedMethodId: optionalUuid,
    customMethod: trimmed.max(120).optional().nullable(),
    response: trimmed.max(5000).optional().nullable(),
  })
  .refine(
    (value) => Boolean(value.selectedMethodId || value.customMethod || value.response),
    { message: "Choose a method, ask for another option, or write a reply." },
  )
  .refine((value) => !(value.selectedMethodId && value.customMethod), {
    message: "Choose one offered method or request a custom one, not both.",
    path: ["customMethod"],
  });

export const portalArrangementMessageSchema = z.object({
  body: trimmed.min(1).max(5000),
});

export const expenseCreateSchema = z.object({
  category: trimmed.min(2).max(80),
  description: trimmed.min(3).max(500),
  amount: z.coerce.number().positive().max(1_000_000_000),
  incurredAt: optionalDate,
  projectId: optionalUuid,
});

export const knowledgeCreateSchema = z
  .object({
    title: trimmed.min(3).max(200),
    category: trimmed.min(2).max(80),
    scope: z.enum(KNOWLEDGE_SCOPES).default("company"),
    department: nullableString,
    agentId: nullableString,
    clientId: optionalUuid,
    projectId: optionalUuid,
    content: trimmed.min(10).max(200_000),
    tags: stringList,
  })
  .refine(
    (value) => {
      if (value.scope === "department") return Boolean(value.department);
      if (value.scope === "agent") return Boolean(value.agentId);
      if (value.scope === "client") return Boolean(value.clientId);
      if (value.scope === "project") return Boolean(value.projectId);
      return true;
    },
    { message: "The selected scope requires its target field.", path: ["scope"] },
  );

export const knowledgeUpdateSchema = z.object({
  title: trimmed.min(3).max(200).optional(),
  category: trimmed.min(2).max(80).optional(),
  scope: z.enum(KNOWLEDGE_SCOPES).optional(),
  department: nullableString,
  agentId: nullableString,
  clientId: optionalUuid,
  projectId: optionalUuid,
  content: trimmed.min(10).max(200_000).optional(),
  tags: stringList,
});

export const supportTicketSchema = z.object({
  subject: trimmed.min(3).max(200),
  description: trimmed.min(10).max(10000),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
});

export const ticketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
});

export const messageCreateSchema = z.object({
  conversationId: z.string().uuid(),
  body: trimmed.min(1).max(10000),
});

export const messageBodySchema = z.object({
  body: trimmed.min(1).max(10000),
});

export const conversationCreateSchema = z.object({
  subject: trimmed.min(3).max(200),
  projectId: optionalUuid,
  body: trimmed.min(1).max(10000),
});

export const approvalDecisionUpdateSchema = z.object({
  status: z.enum(APPROVAL_STATUSES),
  note: z.string().max(2000).optional().nullable(),
});

export type AgentUpdateInput = z.infer<typeof agentUpdateSchema>;
export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type ArtifactCreateInput = z.infer<typeof artifactCreateSchema>;
export type ClientCreateInput = z.infer<typeof clientCreateSchema>;
export type LeadCreateInput = z.infer<typeof leadCreateSchema>;
export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;
export type MilestoneCreateInput = z.infer<typeof milestoneCreateSchema>;

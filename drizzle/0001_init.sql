CREATE TABLE IF NOT EXISTS "clients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "contact_name" text,
  "email" text,
  "phone" text,
  "industry" text,
  "website" text,
  "status" text NOT NULL DEFAULT 'active',
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "clients_status_check" CHECK ("status" IN ('active', 'prospect', 'archived'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL,
  "name" text NOT NULL,
  "password_hash" text NOT NULL,
  "role" text NOT NULL DEFAULT 'staff',
  "client_id" uuid REFERENCES "clients"("id") ON DELETE CASCADE,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "users_role_check" CHECK ("role" IN ('founder', 'staff', 'client')),
  CONSTRAINT "users_client_role_check" CHECK (("role" = 'client') = ("client_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique" ON "users" (lower("email"));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_client_idx" ON "users" ("client_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "ip" text,
  "user_agent" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_hash_unique" ON "sessions" ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "agents" (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "department" text NOT NULL,
  "category" text NOT NULL,
  "role" text NOT NULL,
  "description" text NOT NULL,
  "system_instructions" text NOT NULL DEFAULT '',
  "responsibilities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "capabilities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'planned',
  "model_provider" text,
  "model_name" text,
  "temperature" real NOT NULL DEFAULT 0.3,
  "max_retries" integer NOT NULL DEFAULT 2,
  "can_access_knowledge" boolean NOT NULL DEFAULT true,
  "can_use_external_tools" boolean NOT NULL DEFAULT false,
  "can_access_client_data" boolean NOT NULL DEFAULT false,
  "requires_approval_for_external_actions" boolean NOT NULL DEFAULT true,
  "tools" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "agents_status_check" CHECK ("status" IN ('planned', 'inactive', 'idle', 'working', 'paused', 'error')),
  CONSTRAINT "agents_category_check" CHECK ("category" IN ('Operations', 'Growth', 'Development', 'Creative', 'Quality', 'Support')),
  CONSTRAINT "agents_temperature_check" CHECK ("temperature" >= 0 AND "temperature" <= 2),
  CONSTRAINT "agents_retries_check" CHECK ("max_retries" >= 0 AND "max_retries" <= 10)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agents_department_idx" ON "agents" ("department");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agents_status_idx" ON "agents" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "service_type" text NOT NULL,
  "description" text NOT NULL,
  "requirements" text,
  "status" text NOT NULL DEFAULT 'planning',
  "start_date" timestamptz,
  "due_date" timestamptz,
  "budget" numeric(12, 2),
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "projects_status_check" CHECK ("status" IN ('planning', 'in_progress', 'awaiting_client', 'on_hold', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_client_idx" ON "projects" ("client_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_status_idx" ON "projects" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_agents" (
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "agent_id" text NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
  PRIMARY KEY ("project_id", "agent_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" text NOT NULL,
  "description" text NOT NULL,
  "priority" text NOT NULL DEFAULT 'medium',
  "status" text NOT NULL DEFAULT 'backlog',
  "assigned_agent_id" text REFERENCES "agents"("id") ON DELETE SET NULL,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "client_id" uuid REFERENCES "clients"("id") ON DELETE SET NULL,
  "due_at" timestamptz,
  "input" jsonb,
  "output" jsonb,
  "requires_approval" boolean NOT NULL DEFAULT false,
  "approval_status" text NOT NULL DEFAULT 'not_required',
  "retry_count" integer NOT NULL DEFAULT 0,
  "failure_reason" text,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "tasks_status_check" CHECK ("status" IN ('backlog', 'pending', 'assigned', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled')),
  CONSTRAINT "tasks_priority_check" CHECK ("priority" IN ('low', 'medium', 'high', 'urgent')),
  CONSTRAINT "tasks_approval_check" CHECK ("approval_status" IN ('not_required', 'pending', 'approved', 'rejected', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_status_idx" ON "tasks" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_agent_idx" ON "tasks" ("assigned_agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_project_idx" ON "tasks" ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_client_idx" ON "tasks" ("client_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "task_dependencies" (
  "task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "depends_on_task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  PRIMARY KEY ("task_id", "depends_on_task_id"),
  CONSTRAINT "task_dependencies_not_self" CHECK ("task_id" <> "depends_on_task_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "task_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "type" text NOT NULL,
  "message" text NOT NULL,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_events_task_idx" ON "task_events" ("task_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "milestones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "description" text,
  "position" integer NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'pending',
  "due_date" timestamptz,
  "completed_at" timestamptz,
  "client_visible" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "milestones_status_check" CHECK ("status" IN ('pending', 'in_progress', 'awaiting_approval', 'approved', 'completed', 'blocked'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "milestones_project_idx" ON "milestones" ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "milestones_status_idx" ON "milestones" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "deliverables" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "milestone_id" uuid REFERENCES "milestones"("id") ON DELETE SET NULL,
  "title" text NOT NULL,
  "description" text,
  "file_url" text,
  "status" text NOT NULL DEFAULT 'draft',
  "client_visible" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "deliverables_project_idx" ON "deliverables" ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_updates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "client_visible" boolean NOT NULL DEFAULT true,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_updates_project_idx" ON "project_updates" ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid REFERENCES "projects"("id") ON DELETE CASCADE,
  "milestone_id" uuid REFERENCES "milestones"("id") ON DELETE CASCADE,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE CASCADE,
  "type" text NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "status" text NOT NULL DEFAULT 'pending',
  "requested_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "decided_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "decision_note" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "decided_at" timestamptz,
  CONSTRAINT "approvals_type_check" CHECK ("type" IN ('task', 'milestone', 'deliverable', 'deployment', 'external_message', 'financial')),
  CONSTRAINT "approvals_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "approvals_status_idx" ON "approvals" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "approvals_project_idx" ON "approvals" ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "leads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "company_name" text NOT NULL,
  "contact_name" text,
  "email" text,
  "phone" text,
  "industry" text,
  "website" text,
  "source" text,
  "status" text NOT NULL DEFAULT 'new',
  "notes" text,
  "estimated_value" numeric(12, 2),
  "assigned_agent_id" text REFERENCES "agents"("id") ON DELETE SET NULL,
  "follow_up_at" timestamptz,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "leads_status_check" CHECK ("status" IN ('new', 'researching', 'qualified', 'contacted', 'responded', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'won', 'lost'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_status_idx" ON "leads" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_follow_up_idx" ON "leads" ("follow_up_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lead_activities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "lead_id" uuid NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE,
  "type" text NOT NULL,
  "note" text NOT NULL,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lead_activities_lead_idx" ON "lead_activities" ("lead_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "proposals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "lead_id" uuid REFERENCES "leads"("id") ON DELETE SET NULL,
  "client_id" uuid REFERENCES "clients"("id") ON DELETE SET NULL,
  "title" text NOT NULL,
  "scope" text NOT NULL,
  "deliverables" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "price" numeric(12, 2) NOT NULL,
  "currency" text NOT NULL DEFAULT 'USD',
  "timeline" text,
  "status" text NOT NULL DEFAULT 'draft',
  "valid_until" timestamptz,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "proposals_status_check" CHECK ("status" IN ('draft', 'sent', 'accepted', 'rejected', 'expired'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposals_status_idx" ON "proposals" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "agent_executions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_id" text NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE SET NULL,
  "status" text NOT NULL DEFAULT 'running',
  "provider" text,
  "model" text,
  "input_tokens" integer,
  "output_tokens" integer,
  "cost_usd" numeric(12, 6),
  "latency_ms" integer,
  "error" text,
  "request_meta" jsonb,
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "finished_at" timestamptz,
  CONSTRAINT "agent_executions_status_check" CHECK ("status" IN ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_executions_agent_idx" ON "agent_executions" ("agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_executions_status_idx" ON "agent_executions" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_executions_started_idx" ON "agent_executions" ("started_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "subject" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_client_idx" ON "conversations" ("client_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "conversation_id" uuid NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
  "sender_role" text NOT NULL,
  "sender_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "body" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "messages_sender_check" CHECK ("sender_role" IN ('client', 'nexa'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "messages_conversation_idx" ON "messages" ("conversation_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "subject" text NOT NULL,
  "description" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "priority" text NOT NULL DEFAULT 'medium',
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "support_tickets_status_check" CHECK ("status" IN ('open', 'in_progress', 'resolved', 'closed')),
  CONSTRAINT "support_tickets_priority_check" CHECK ("priority" IN ('low', 'medium', 'high', 'urgent'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_client_idx" ON "support_tickets" ("client_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" text NOT NULL,
  "category" text NOT NULL,
  "scope" text NOT NULL DEFAULT 'company',
  "department" text,
  "agent_id" text REFERENCES "agents"("id") ON DELETE CASCADE,
  "client_id" uuid REFERENCES "clients"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE CASCADE,
  "content" text NOT NULL,
  "tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "knowledge_scope_check" CHECK ("scope" IN ('company', 'department', 'agent', 'client', 'project')),
  CONSTRAINT "knowledge_scope_target_check" CHECK (
    ("scope" = 'company')
    OR ("scope" = 'department' AND "department" IS NOT NULL)
    OR ("scope" = 'agent' AND "agent_id" IS NOT NULL)
    OR ("scope" = 'client' AND "client_id" IS NOT NULL)
    OR ("scope" = 'project' AND "project_id" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "knowledge_scope_idx" ON "knowledge_documents" ("scope");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "knowledge_client_idx" ON "knowledge_documents" ("client_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "invoices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "number" text NOT NULL,
  "status" text NOT NULL DEFAULT 'draft',
  "issue_date" timestamptz NOT NULL DEFAULT now(),
  "due_date" timestamptz,
  "subtotal" numeric(12, 2) NOT NULL DEFAULT '0',
  "tax" numeric(12, 2) NOT NULL DEFAULT '0',
  "total" numeric(12, 2) NOT NULL DEFAULT '0',
  "currency" text NOT NULL DEFAULT 'USD',
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "invoices_status_check" CHECK ("status" IN ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_number_unique" ON "invoices" ("number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_client_idx" ON "invoices" ("client_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_status_idx" ON "invoices" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "invoice_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "invoice_id" uuid NOT NULL REFERENCES "invoices"("id") ON DELETE CASCADE,
  "description" text NOT NULL,
  "quantity" numeric(12, 2) NOT NULL DEFAULT '1',
  "unit_price" numeric(12, 2) NOT NULL,
  "amount" numeric(12, 2) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoice_items_invoice_idx" ON "invoice_items" ("invoice_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "invoice_id" uuid NOT NULL REFERENCES "invoices"("id") ON DELETE CASCADE,
  "amount" numeric(12, 2) NOT NULL,
  "method" text NOT NULL,
  "reference" text,
  "paid_at" timestamptz NOT NULL DEFAULT now(),
  "recorded_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_invoice_idx" ON "payments" ("invoice_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "expenses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "category" text NOT NULL,
  "description" text NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "incurred_at" timestamptz NOT NULL DEFAULT now(),
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "expenses_incurred_idx" ON "expenses" ("incurred_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "workflows" (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "description" text NOT NULL,
  "trigger" text NOT NULL DEFAULT 'manual',
  "schedule" text,
  "enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "workflow_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "workflow_id" text NOT NULL REFERENCES "workflows"("id") ON DELETE CASCADE,
  "status" text NOT NULL DEFAULT 'running',
  "trigger" text NOT NULL DEFAULT 'manual',
  "input" jsonb,
  "output" jsonb,
  "error" text,
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "finished_at" timestamptz,
  "duration_ms" integer,
  CONSTRAINT "workflow_runs_status_check" CHECK ("status" IN ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflow_runs_workflow_idx" ON "workflow_runs" ("workflow_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflow_runs_status_idx" ON "workflow_runs" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" text,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text,
  "metadata" jsonb,
  "ip" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_created_idx" ON "audit_logs" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_entity_idx" ON "audit_logs" ("entity_type", "entity_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "href" text,
  "read_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_user_idx" ON "notifications" ("user_id");

-- Billing, payment coordination and manual payment recording.
-- Additive only: no table or column is dropped and no existing row is deleted.

ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "milestone_id" uuid REFERENCES "milestones"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'standard';
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "description" text;
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "payment_terms" text;
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "discount" numeric(12, 2) NOT NULL DEFAULT '0';
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_kind_check" CHECK ("kind" IN ('standard', 'advance', 'milestone', 'project'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_milestone_idx" ON "invoices" ("milestone_id");
--> statement-breakpoint

ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "currency" text NOT NULL DEFAULT 'USD';
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'received';
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "notes" text;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "client_description" text;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reversed_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reversed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reversal_reason" text;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_status_check" CHECK ("status" IN ('received', 'reversed'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
-- Existing payments inherit the currency of their invoice instead of the USD default.
UPDATE "payments" p SET "currency" = i."currency" FROM "invoices" i WHERE p."invoice_id" = i."id";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payments_invoice_idempotency_unique" ON "payments" ("invoice_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_status_idx" ON "payments" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_paid_at_idx" ON "payments" ("paid_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "payment_methods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "instructions" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payment_methods_name_unique" ON "payment_methods" (lower("name"));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_methods_active_idx" ON "payment_methods" ("is_active");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "billing_arrangements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "invoice_id" uuid REFERENCES "invoices"("id") ON DELETE SET NULL,
  "milestone_id" uuid REFERENCES "milestones"("id") ON DELETE SET NULL,
  "title" text NOT NULL,
  "status" text NOT NULL DEFAULT 'draft',
  "amount" numeric(12, 2),
  "currency" text NOT NULL DEFAULT 'USD',
  "payment_terms" text,
  "due_date" timestamptz,
  "offered_methods" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "selected_method_id" uuid REFERENCES "payment_methods"("id") ON DELETE SET NULL,
  "selected_method_label" text,
  "client_response" text,
  "internal_notes" text,
  "agreed_at" timestamptz,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "billing_arrangements_status_check" CHECK ("status" IN ('draft', 'method_requested', 'client_responded', 'agreed', 'closed', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_arrangements_client_idx" ON "billing_arrangements" ("client_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_arrangements_invoice_idx" ON "billing_arrangements" ("invoice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_arrangements_project_idx" ON "billing_arrangements" ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_arrangements_status_idx" ON "billing_arrangements" ("status");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "billing_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "arrangement_id" uuid NOT NULL REFERENCES "billing_arrangements"("id") ON DELETE CASCADE,
  "author_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "author_role" text NOT NULL,
  "visibility" text NOT NULL DEFAULT 'client',
  "body" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "billing_messages_author_role_check" CHECK ("author_role" IN ('internal', 'client')),
  CONSTRAINT "billing_messages_visibility_check" CHECK ("visibility" IN ('internal', 'client'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_messages_arrangement_idx" ON "billing_messages" ("arrangement_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "billing_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "invoice_id" uuid REFERENCES "invoices"("id") ON DELETE SET NULL,
  "payment_id" uuid REFERENCES "payments"("id") ON DELETE SET NULL,
  "arrangement_id" uuid REFERENCES "billing_arrangements"("id") ON DELETE SET NULL,
  "action" text NOT NULL,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" text,
  "previous_values" jsonb,
  "new_values" jsonb,
  "note" text,
  "client_visible" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_client_idx" ON "billing_events" ("client_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_invoice_idx" ON "billing_events" ("invoice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_arrangement_idx" ON "billing_events" ("arrangement_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_created_idx" ON "billing_events" ("created_at");

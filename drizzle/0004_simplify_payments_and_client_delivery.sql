-- Simplify payments to a single paid / not paid flag per project, remove the
-- invoice/partial-payment/billing-arrangement system, and store uploaded
-- deliverable files in the database.

-- Carry over projects that already have a fully paid invoice before dropping.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "payment_status" text NOT NULL DEFAULT 'unpaid';
--> statement-breakpoint
UPDATE "projects" SET "payment_status" = 'paid'
WHERE "id" IN (
  SELECT "project_id" FROM "invoices"
  WHERE "status" = 'paid' AND "project_id" IS NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "projects" ADD CONSTRAINT "projects_payment_status_check"
    CHECK ("payment_status" IN ('unpaid', 'paid'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

ALTER TABLE "deliverables" ADD COLUMN IF NOT EXISTS "file_name" text;
--> statement-breakpoint
ALTER TABLE "deliverables" ADD COLUMN IF NOT EXISTS "file_mime_type" text;
--> statement-breakpoint
ALTER TABLE "deliverables" ADD COLUMN IF NOT EXISTS "file_size" integer;
--> statement-breakpoint
ALTER TABLE "deliverables" ADD COLUMN IF NOT EXISTS "file_data" bytea;
--> statement-breakpoint

DROP TABLE IF EXISTS "billing_events" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "billing_messages" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "billing_arrangements" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "payments" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "invoice_items" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "payment_methods" CASCADE;
--> statement-breakpoint
DROP TABLE IF EXISTS "invoices" CASCADE;
--> statement-breakpoint

-- Keep already-seeded agents consistent with the new tool catalog.
UPDATE "agents"
SET "tools" = (("tools" - 'invoices.read') - 'payments.execute') || '["project_payments.read"]'::jsonb
WHERE "tools" ? 'invoices.read' OR "tools" ? 'payments.execute';
--> statement-breakpoint

DELETE FROM "workflows" WHERE "id" = 'overdue-invoice-check';

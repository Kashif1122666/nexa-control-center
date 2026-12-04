CREATE TABLE IF NOT EXISTS "web_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE SET NULL,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL,
  "client_id" uuid REFERENCES "clients"("id") ON DELETE SET NULL,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "slug" text NOT NULL,
  "status" text NOT NULL DEFAULT 'draft',
  "spec" jsonb NOT NULL,
  "html" text NOT NULL,
  "created_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "web_artifacts_kind_check" CHECK ("kind" IN ('business_card', 'website')),
  CONSTRAINT "web_artifacts_status_check" CHECK ("status" IN ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_artifacts_slug_unique" ON "web_artifacts" ("slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_artifacts_task_idx" ON "web_artifacts" ("task_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_artifacts_project_idx" ON "web_artifacts" ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_artifacts_client_idx" ON "web_artifacts" ("client_id");

export type WorkflowDefinition = {
  id: string;
  name: string;
  description: string;
  trigger: "manual" | "cron" | "event";
  schedule: string | null;
  enabled: boolean;
};

/**
 * Workflow catalog. The actual business logic lives in `runner.ts`; cron handlers
 * only invoke the named workflow. Schedules are standard five-field cron
 * expressions and are registered with Inngest when it is configured.
 */
export const workflowDefinitions: WorkflowDefinition[] = [
  {
    id: "daily-company-report",
    name: "Daily company report",
    description:
      "Summarises real agent, task, project, client and approval counts for the founder.",
    trigger: "cron",
    schedule: "0 8 * * *",
    enabled: true,
  },
  {
    id: "lead-follow-up-reminders",
    name: "Lead follow-up reminders",
    description:
      "Notifies the founder about leads whose follow-up date has passed.",
    trigger: "cron",
    schedule: "0 9 * * *",
    enabled: true,
  },
  {
    id: "project-deadline-check",
    name: "Project deadline check",
    description:
      "Flags projects that are due within seven days or already overdue.",
    trigger: "cron",
    schedule: "0 9 * * *",
    enabled: true,
  },
  {
    id: "system-health-check",
    name: "System health check",
    description:
      "Measures database latency and records agents in an error state.",
    trigger: "cron",
    schedule: "*/30 * * * *",
    enabled: true,
  },
  {
    id: "overdue-invoice-check",
    name: "Overdue invoice check",
    description:
      "Finds unpaid invoices past their due date and notifies the founder.",
    trigger: "cron",
    schedule: "0 10 * * *",
    enabled: true,
  },
];

export const workflowSeedById = new Map(
  workflowDefinitions.map((workflow) => [workflow.id, workflow]),
);

import { Inngest } from "inngest";

import { workflowDefinitions } from "@/lib/workflows/definitions";
import { runWorkflow } from "@/lib/workflows/runner";

/**
 * Inngest is the optional background scheduler. Manual runs work without it; when
 * `INNGEST_EVENT_KEY`/`INNGEST_SIGNING_KEY` are configured and the dev server is
 * running, these cron functions call the exact same runner.
 */
export const inngest = new Inngest({
  id: "nexa-labs",
  name: "Nexa Labs",
});

export const workflowFunctions = workflowDefinitions
  .filter((workflow) => workflow.trigger === "cron" && workflow.schedule)
  .map((workflow) =>
    inngest.createFunction(
      {
        id: `workflow-${workflow.id}`,
        name: workflow.name,
        description: workflow.description,
        triggers: [{ cron: workflow.schedule as string }],
      },
      async () => runWorkflow(workflow.id, { trigger: "cron" }),
    ),
  );

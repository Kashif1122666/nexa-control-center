import { serve } from "inngest/next";

import { inngest, workflowFunctions } from "@/lib/workflows/inngest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: workflowFunctions,
});

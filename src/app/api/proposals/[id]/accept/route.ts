import { z } from "zod";

import { requireApiInternal } from "@/lib/auth/guards";
import { acceptProposalAndCreateProject } from "@/lib/proposals/service";
import { handleApiError, ok, readJson } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({
  serviceType: z.string().trim().max(120).optional(),
});

export async function POST(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, schema);
    const result = await acceptProposalAndCreateProject(id, input, actor);
    return ok(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

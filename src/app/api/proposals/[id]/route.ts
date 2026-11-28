import { z } from "zod";

import { requireApiInternal } from "@/lib/auth/guards";
import { updateProposalStatus } from "@/lib/proposals/service";
import { handleApiError, ok, readJson } from "@/lib/http";
import { PROPOSAL_STATUSES } from "@/types/domain";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({ status: z.enum(PROPOSAL_STATUSES) });

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, schema);
    const updated = await updateProposalStatus(id, input.status, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

import { requireApiInternal } from "@/lib/auth/guards";
import { ApiError, handleApiError, ok, readJson } from "@/lib/http";
import { getTaskWithDetails, updateTask } from "@/lib/tasks/service";
import { taskUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    await requireApiInternal();
    const { id } = await context.params;
    const details = await getTaskWithDetails(id);
    if (!details) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");
    return ok(details);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireApiInternal();
    const { id } = await context.params;
    const input = await readJson(request, taskUpdateSchema);
    const updated = await updateTask(id, input, actor);
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

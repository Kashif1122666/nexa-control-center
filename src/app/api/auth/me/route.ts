import { getSessionUser } from "@/lib/auth/session";
import { handleApiError, ok } from "@/lib/http";

export async function GET() {
  try {
    const user = await getSessionUser();
    return ok({
      user: user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            clientId: user.clientId,
          }
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

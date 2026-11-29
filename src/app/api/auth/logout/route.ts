import { recordAudit } from "@/lib/audit";
import {
  destroyCurrentSession,
  getSessionUser,
  SESSION_COOKIE,
} from "@/lib/auth/session";
import { assertSameOrigin, getClientIp, handleApiError, ok } from "@/lib/http";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getSessionUser();
    await destroyCurrentSession();

    if (user) {
      await recordAudit({
        actor: user,
        action: "auth.logout",
        entityType: "user",
        entityId: user.id,
        ip: getClientIp(request),
      });
    }

    const response = ok({ signedOut: true });
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

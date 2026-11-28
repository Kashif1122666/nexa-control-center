import { sql } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  createSession,
  sessionCookieOptions,
} from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import {
  ApiError,
  getClientIp,
  handleApiError,
  ok,
  readJson,
} from "@/lib/http";

const schema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
  portal: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const input = await readJson(request, schema);
    const ip = getClientIp(request);
    const email = input.email.toLowerCase();

    const ipLimit = checkRateLimit(`login-ip:${ip}`, 30, 15 * 60 * 1000);
    const accountLimit = checkRateLimit(`login:${ip}:${email}`, 10, 15 * 60 * 1000);

    if (!ipLimit.allowed || !accountLimit.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        "Too many sign-in attempts. Please wait and try again.",
      );
    }

    const db = await getDb();
    const [user] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);

    const passwordOk = user
      ? await verifyPassword(input.password, user.passwordHash)
      : false;

    if (!user || !passwordOk || !user.isActive) {
      await recordAudit({
        action: "auth.login_failed",
        entityType: "user",
        entityId: user?.id ?? null,
        metadata: { email, portal: input.portal },
        ip,
      });
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    const isClient = user.role === "client";
    if (input.portal !== isClient) {
      throw new ApiError(
        403,
        "WRONG_PORTAL",
        input.portal
          ? "This account is not a client account. Use the control center sign in."
          : "Client accounts must sign in through the client portal.",
      );
    }

    const token = await createSession(user.id, {
      ip,
      userAgent: request.headers.get("user-agent"),
    });

    await recordAudit({
      actor: { id: user.id, role: user.role },
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      ip,
    });

    const response = ok({
      redirect: isClient ? "/portal" : "/",
      user: { id: user.id, name: user.name, role: user.role },
    });
    response.cookies.set("nexa_session", token, sessionCookieOptions());
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

import { redirect } from "next/navigation";

import { ApiError } from "@/lib/http";
import {
  getSessionUser,
  isInternalRole,
  type AuthUser,
} from "@/lib/auth/session";
import type { UserRole } from "@/types/domain";

export async function requireInternalUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (!isInternalRole(user.role)) {
    redirect("/portal");
  }
  return user;
}

export async function requireClientUser(): Promise<AuthUser & { clientId: string }> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/portal/login");
  }
  if (user.role !== "client" || !user.clientId) {
    redirect("/");
  }
  return { ...user, clientId: user.clientId };
}

export async function requireApiUser(roles?: UserRole[]): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  if (roles && !roles.includes(user.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do that.");
  }
  return user;
}

export async function requireApiInternal(): Promise<AuthUser> {
  return requireApiUser(["founder", "staff"]);
}

export async function requireApiFounder(): Promise<AuthUser> {
  return requireApiUser(["founder"]);
}

export async function requireApiClient(): Promise<AuthUser & { clientId: string }> {
  const user = await requireApiUser(["client"]);
  if (!user.clientId) {
    throw new ApiError(403, "NO_CLIENT_SCOPE", "This account is not linked to a client.");
  }
  return { ...user, clientId: user.clientId };
}

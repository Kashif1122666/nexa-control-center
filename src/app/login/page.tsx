import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { getSessionUser, isInternalRole } from "@/lib/auth/session";

export const metadata = { title: "Sign in | Nexa Control Center" };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(isInternalRole(user.role) ? "/" : "/portal");
  }

  const devHint =
    process.env.NODE_ENV !== "production" && !process.env.FOUNDER_PASSWORD
      ? "founder@nexalabs.local\nnexa-dev-password"
      : null;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/login" className="text-3xl font-bold tracking-tight">
            Nexa<span className="text-blue-500">Labs</span>
          </Link>
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-zinc-500">
            AI Company Operating System
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl md:p-8">
          <h1 className="text-xl font-semibold text-white">Control center sign in</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Internal access for the founder and staff.
          </p>

          <div className="mt-6">
            <LoginForm devHint={devHint} />
          </div>

          <p className="mt-6 border-t border-zinc-800 pt-4 text-center text-xs text-zinc-500">
            A client?{" "}
            <Link href="/portal/login" className="text-blue-400 hover:text-blue-300">
              Open the client portal
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

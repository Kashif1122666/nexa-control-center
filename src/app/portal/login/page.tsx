import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { getSessionUser, isInternalRole } from "@/lib/auth/session";

export const metadata = { title: "Client portal | Nexa Labs" };

export default async function PortalLoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(isInternalRole(user.role) ? "/" : "/portal");
  }

  const devHint =
    process.env.NODE_ENV !== "production" && !process.env.DEMO_CLIENT_PASSWORD
      ? "client@nexalabs.local\nnexa-dev-client"
      : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12 text-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-3xl font-bold tracking-tight">
            Nexa<span className="text-blue-600">Labs</span>
          </p>
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
            Client Portal
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl md:p-8">
          <h1 className="text-xl font-semibold">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your projects, review and download deliverables, and approve finished work.
          </p>

          <div className="mt-6">
            <LoginForm portal devHint={devHint} />
          </div>

          <p className="mt-6 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
            Nexa Labs team member?{" "}
            <Link href="/login" className="text-blue-600 hover:text-blue-500">
              Control center sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

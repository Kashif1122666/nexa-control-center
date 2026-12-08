import Link from "next/link";

import { LogoutButton } from "@/components/ui/api-form";
import { requireClientUser } from "@/lib/auth/guards";
import { getDb } from "@/db/client";
import { clients } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const navItems = [
  { label: "Overview", href: "/portal" },
  { label: "Projects", href: "/portal/projects" },
  { label: "Invoices", href: "/portal/invoices" },
  { label: "Billing", href: "/portal/billing" },
  { label: "Support", href: "/portal/support" },
  { label: "Messages", href: "/portal/messages" },
];

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireClientUser();
  const db = await getDb();
  const [client] = await db
    .select({ name: clients.name })
    .from(clients)
    .where(eq(clients.id, user.clientId))
    .limit(1);

  return (
    <div className="min-h-screen">
      <header className="border-b border-zinc-800 bg-[#0e0e11]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <div>
            <Link href="/portal" className="text-xl font-bold tracking-tight">
              Nexa<span className="text-blue-500">Labs</span>
            </Link>
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
              Client portal
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm text-zinc-200">{client?.name ?? user.name}</p>
              <p className="text-xs text-zinc-500">{user.email}</p>
            </div>
            <LogoutButton portal />
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-8">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-[11px] text-zinc-600 md:px-6">
        Nexa Labs client portal · You can only see your own projects, invoices and messages.
      </footer>
    </div>
  );
}

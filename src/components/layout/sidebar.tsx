"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { LogoutButton } from "@/components/ui/api-form";
import { cn } from "@/lib/format";

type NavItem = { label: string; href: string; badge?: number };

const groups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Operations",
    items: [
      { label: "Overview", href: "/" },
      { label: "AI Agents", href: "/agents" },
      { label: "Tasks", href: "/tasks" },
      { label: "Approvals", href: "/approvals" },
    ],
  },
  {
    label: "Business",
    items: [
      { label: "Projects", href: "/projects" },
      { label: "Web deliverables", href: "/artifacts" },
      { label: "Clients", href: "/clients" },
      { label: "Leads", href: "/leads" },
      { label: "Proposals", href: "/proposals" },
      { label: "Finance", href: "/finance" },
    ],
  },
  {
    label: "Company",
    items: [
      { label: "Knowledge", href: "/knowledge" },
      { label: "Analytics", href: "/analytics" },
      { label: "Workflows", href: "/workflows" },
      { label: "Settings", href: "/settings" },
    ],
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Navigation({
  pathname,
  onNavigate,
  pendingApprovals,
}: {
  pathname: string;
  onNavigate?: () => void;
  pendingApprovals: number;
}) {
  return (
    <nav className="mt-8 space-y-6">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
            {group.label}
          </p>
          <div className="mt-2 space-y-1">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition",
                    active
                      ? "bg-blue-600/15 font-medium text-blue-300"
                      : "text-zinc-400 hover:bg-zinc-800/70 hover:text-white",
                  )}
                >
                  <span>{item.label}</span>
                  {item.href === "/approvals" && pendingApprovals > 0 && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {pendingApprovals}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div>
      <Link href="/" className="text-2xl font-bold tracking-tight">
        Nexa<span className="text-blue-500">Labs</span>
      </Link>
      <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
        AI Company Operating System
      </p>
    </div>
  );
}

function Footer({
  name,
  role,
  sampleData,
}: {
  name: string;
  role: string;
  sampleData: boolean;
}) {
  return (
    <div className="border-t border-zinc-800 pt-4">
      <p className="text-sm font-medium text-zinc-200">{name}</p>
      <p className="mt-0.5 text-xs capitalize text-zinc-500">{role}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <LogoutButton />
        {sampleData && (
          <span className="rounded border border-amber-500/20 bg-amber-500/5 px-1.5 py-0.5 text-[10px] text-amber-300/70">
            Sample data
          </span>
        )}
      </div>
    </div>
  );
}

export default function Sidebar({
  user,
  pendingApprovals,
  sampleData,
}: {
  user: { name: string; role: string };
  pendingApprovals: number;
  sampleData: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r border-zinc-800 bg-[#0e0e11] px-4 py-6 md:flex">
        <Brand />
        <div className="flex-1">
          <Navigation pathname={pathname} pendingApprovals={pendingApprovals} />
        </div>
        <div className="mt-6">
          <Footer name={user.name} role={user.role} sampleData={sampleData} />
        </div>
      </aside>

      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-zinc-800 bg-[#0e0e11] px-5 py-3 md:hidden">
        <Link href="/" className="text-xl font-bold tracking-tight">
          Nexa<span className="text-blue-500">Labs</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          className="flex size-10 items-center justify-center rounded-lg border border-zinc-700 text-lg text-zinc-300"
        >
          {open ? "✕" : "☰"}
        </button>
      </header>

      {open && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col overflow-y-auto border-r border-zinc-800 bg-[#0e0e11] px-4 py-5 transition-transform duration-200 md:hidden",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-start justify-between">
          <Brand />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg px-2 py-1 text-lg text-zinc-400"
          >
            ✕
          </button>
        </div>
        <div className="flex-1">
          <Navigation
            pathname={pathname}
            pendingApprovals={pendingApprovals}
            onNavigate={() => setOpen(false)}
          />
        </div>
        <div className="mt-6">
          <Footer name={user.name} role={user.role} sampleData={sampleData} />
        </div>
      </aside>
    </>
  );
}

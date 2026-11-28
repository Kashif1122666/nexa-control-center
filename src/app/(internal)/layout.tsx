import { and, eq, sql } from "drizzle-orm";

import Sidebar from "@/components/layout/sidebar";
import { getDb } from "@/db/client";
import { approvals, notifications } from "@/db/schema";
import { requireInternalUser } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export default async function InternalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireInternalUser();
  const db = await getDb();

  const [pending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(approvals)
    .where(eq(approvals.status, "pending"));

  const [unread] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(eq(notifications.userId, user.id), sql`${notifications.readAt} IS NULL`),
    );

  const sampleData =
    process.env.NODE_ENV !== "production" && process.env.SEED_DEMO_DATA !== "false";

  return (
    <div className="min-h-screen">
      <Sidebar
        user={{ name: user.name, role: user.role }}
        pendingApprovals={pending?.count ?? 0}
        sampleData={sampleData}
      />
      <div className="md:pl-64">
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-[1400px] px-4 pb-6 text-[11px] text-zinc-600 md:px-8">
          Nexa Labs internal control center · {unread?.count ?? 0} unread
          notification{(unread?.count ?? 0) === 1 ? "" : "s"} ·{" "}
          {process.env.DATABASE_URL ? "PostgreSQL" : "Embedded PostgreSQL (local)"}
        </footer>
      </div>
    </div>
  );
}

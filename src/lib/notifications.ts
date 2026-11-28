import { eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { notifications, users } from "@/db/schema";

export async function notifyUser(input: {
  userId: string;
  title: string;
  body: string;
  href?: string | null;
}): Promise<void> {
  const db = await getDb();
  await db.insert(notifications).values({
    userId: input.userId,
    title: input.title,
    body: input.body,
    href: input.href ?? null,
  });
}

export async function notifyFounders(input: {
  title: string;
  body: string;
  href?: string | null;
}): Promise<void> {
  const db = await getDb();
  const founders = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "founder"));

  if (founders.length === 0) return;

  await db.insert(notifications).values(
    founders.map((founder) => ({
      userId: founder.id,
      title: input.title,
      body: input.body,
      href: input.href ?? null,
    })),
  );
}

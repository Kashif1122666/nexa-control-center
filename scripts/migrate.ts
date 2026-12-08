import { createDbHandle } from "@/db/client";

/**
 * Apply pending SQL migrations without seeding or touching existing rows.
 *
 * Useful for provisioning a PostgreSQL/Neon database before deploying:
 * `npm run db:migrate` (reads DATABASE_URL from .env.local when present).
 */
async function main(): Promise<void> {
  const handle = await createDbHandle({ seed: false });

  try {
    console.info(`[db] migrations applied (${handle.mode})`);
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error("[db] migration failed", error);
  process.exitCode = 1;
});

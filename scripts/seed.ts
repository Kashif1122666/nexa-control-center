import { createDbHandle } from "@/db/client";

/**
 * Explicit database bootstrap.
 *
 * The application also runs migrations and seeding automatically on first boot.
 * This script exists for provisioning a database before starting the app (and
 * for the `npm run db:seed` workflow referenced by the seed warnings).
 */
async function main(): Promise<void> {
  const handle = await createDbHandle();

  try {
    console.info(`[db] migrations and seed complete (${handle.mode})`);
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error("[db] seed failed", error);
  process.exitCode = 1;
});

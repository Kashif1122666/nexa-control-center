import fs from "node:fs";
import net from "node:net";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";

import * as schema from "@/db/schema";

export type Database = PgDatabase<never, typeof schema>;

export type DbTransaction = {
  query: (statement: string) => Promise<Record<string, unknown>[]>;
  exec: (statement: string) => Promise<void>;
};

export type DbHandle = {
  db: Database;
  mode: "pglite" | "postgres";
  query: (statement: string) => Promise<Record<string, unknown>[]>;
  exec: (statement: string) => Promise<void>;
  /** Run a unit of work on one connection inside a real transaction. */
  transaction: <T>(fn: (tx: DbTransaction) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

// Node's Happy Eyeballs default (250ms) can abort every address before a TCP
// handshake to a remote/managed PostgreSQL instance completes, which surfaces
// as ETIMEDOUT. Give remote connections enough time to be established.
net.setDefaultAutoSelectFamilyAttemptTimeout(
  Number(process.env.DB_CONNECT_ATTEMPT_TIMEOUT_MS ?? "5000"),
);

function splitStatements(source: string): string[] {
  return source
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function runMigrations(
  handle: Pick<DbHandle, "exec" | "query" | "transaction">,
): Promise<void> {
  await handle.exec(`
    CREATE TABLE IF NOT EXISTS "_nexa_migrations" (
      "id" text PRIMARY KEY,
      "applied_at" timestamptz NOT NULL DEFAULT now()
    )
  `);

  const appliedRows = await handle.query(
    'SELECT "id" FROM "_nexa_migrations" ORDER BY "id"',
  );
  const applied = new Set(appliedRows.map((row) => String(row.id)));

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory not found: ${MIGRATIONS_DIR}`);
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;

    const statements = splitStatements(
      fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
    );

    try {
      await handle.transaction(async (tx) => {
        for (const statement of statements) {
          await tx.exec(statement);
        }
        await tx.exec(
          `INSERT INTO "_nexa_migrations" ("id") VALUES ('${file.replace(/'/g, "''")}')`,
        );
      });
      console.info(`[db] applied migration ${file}`);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, {
        cause: error,
      });
    }
  }
}

async function createPgliteHandle(): Promise<DbHandle> {
  const dataDir =
    process.env.PGLITE_DATA_DIR ??
    path.join(process.cwd(), ".data", "nexa");

  if (dataDir !== "memory://") {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const client = new PGlite(dataDir);
  await client.waitReady;

  const db = drizzlePglite(client, { schema }) as unknown as Database;

  return {
    db,
    mode: "pglite",
    query: async (statement) => {
      const result = await client.query<Record<string, unknown>>(statement);
      return result.rows;
    },
    exec: async (statement) => {
      await client.exec(statement);
    },
    transaction: async (fn) => {
      await client.exec("BEGIN");
      try {
        const result = await fn({
          query: async (statement) => {
            const queryResult =
              await client.query<Record<string, unknown>>(statement);
            return queryResult.rows;
          },
          exec: async (statement) => {
            await client.exec(statement);
          },
        });
        await client.exec("COMMIT");
        return result;
      } catch (error) {
        await client.exec("ROLLBACK").catch(() => undefined);
        throw error;
      }
    },
    close: async () => {
      await client.close();
    },
  };
}

async function createPostgresHandle(connectionString: string): Promise<DbHandle> {
  const pool = new Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? "10"),
    ssl:
      process.env.DATABASE_SSL === "true"
        ? { rejectUnauthorized: false }
        : undefined,
  });

  const db = drizzleNode(pool, { schema }) as unknown as Database;

  return {
    db,
    mode: "postgres",
    query: async (statement) => {
      const result = await pool.query(statement);
      return result.rows as Record<string, unknown>[];
    },
    exec: async (statement) => {
      await pool.query(statement);
    },
    transaction: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          query: async (statement) => {
            const queryResult = await client.query(statement);
            return queryResult.rows as Record<string, unknown>[];
          },
          exec: async (statement) => {
            await client.query(statement);
          },
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    close: async () => {
      await pool.end();
    },
  };
}

/**
 * Create a database handle. Uses a real PostgreSQL server when DATABASE_URL is
 * set, otherwise an embedded PostgreSQL-compatible database (PGlite) stored in
 * `.data/nexa`. Both speak the same SQL dialect and share the same schema.
 */
export async function createDbHandle(options?: {
  databaseUrl?: string;
  seed?: boolean;
  includeDemoData?: boolean;
}): Promise<DbHandle> {
  const connectionString = options?.databaseUrl ?? process.env.DATABASE_URL;

  // A serverless deployment has no writable persistent filesystem, so falling
  // back to the embedded database would silently lose data. Fail clearly.
  if (!connectionString && process.env.NODE_ENV === "production") {
    throw new Error(
      "DATABASE_URL is required in production. Point it at a PostgreSQL database (for example Neon).",
    );
  }

  const handle = connectionString
    ? await createPostgresHandle(connectionString)
    : await createPgliteHandle();

  try {
    await runMigrations(handle);
    if (options?.seed !== false) {
      const { seedDatabase } = await import("@/db/seed");
      await seedDatabase(handle, {
        includeDemoData: options?.includeDemoData,
      });
    }
  } catch (error) {
    await handle.close().catch(() => undefined);
    throw error;
  }

  return handle;
}

const globalForDb = globalThis as unknown as {
  __nexaDbHandle?: Promise<DbHandle>;
};

export function getDbHandle(): Promise<DbHandle> {
  if (!globalForDb.__nexaDbHandle) {
    globalForDb.__nexaDbHandle = createDbHandle().catch((error) => {
      globalForDb.__nexaDbHandle = undefined;
      throw error;
    });
  }
  return globalForDb.__nexaDbHandle;
}

export async function getDb(): Promise<Database> {
  return (await getDbHandle()).db;
}

export function getDatabaseMode(): "pglite" | "postgres" {
  return process.env.DATABASE_URL ? "postgres" : "pglite";
}

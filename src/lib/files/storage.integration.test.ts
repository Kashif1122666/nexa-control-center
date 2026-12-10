import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { getDb } from "@/db/client";
import { deliverables, projects } from "@/db/schema";

process.env.PGLITE_DATA_DIR = "memory://";
process.env.SEED_DEMO_DATA = "true";
process.env.FOUNDER_PASSWORD = "integration-founder-password";
process.env.DEMO_CLIENT_PASSWORD = "integration-client-password";

type Database = Awaited<ReturnType<typeof getDb>>;

let db: Database;
let projectId: string;

beforeAll(async () => {
  db = await getDb();
  const [project] = await db.select({ id: projects.id }).from(projects).limit(1);
  if (!project) throw new Error("Integration database was not seeded as expected.");
  projectId = project.id;
}, 30_000);

describe("deliverable file storage", () => {
  it("round-trips uploaded file bytes through the database", async () => {
    const bytes = new Uint8Array([0, 1, 2, 13, 10, 250, 251, 252, 255]);

    const [created] = await db
      .insert(deliverables)
      .values({
        projectId,
        title: "Integration file",
        fileName: "integration.bin",
        fileMimeType: "application/octet-stream",
        fileSize: bytes.length,
        fileData: bytes,
        status: "delivered",
        clientVisible: true,
      })
      .returning({ id: deliverables.id });

    const [stored] = await db
      .select({
        fileData: deliverables.fileData,
        fileName: deliverables.fileName,
        fileSize: deliverables.fileSize,
      })
      .from(deliverables)
      .where(eq(deliverables.id, created!.id));

    expect(stored?.fileName).toBe("integration.bin");
    expect(stored?.fileSize).toBe(bytes.length);
    expect(Array.from(stored?.fileData ?? [])).toEqual(Array.from(bytes));
  });
});

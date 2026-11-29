import { describe, expect, it } from "vitest";

import {
  computeProjectProgress,
  nextMilestone,
  templateForService,
} from "@/lib/projects/progress";

describe("computeProjectProgress", () => {
  it("returns 0 when no milestone exists instead of inventing progress", () => {
    expect(computeProjectProgress([])).toBe(0);
  });

  it("returns 0 when every milestone is still pending", () => {
    expect(computeProjectProgress([{ status: "pending" }, { status: "pending" }])).toBe(0);
  });

  it("returns 100 only when every milestone is complete", () => {
    expect(
      computeProjectProgress([{ status: "completed" }, { status: "approved" }]),
    ).toBe(100);
  });

  it("derives partial progress from real milestone states", () => {
    expect(
      computeProjectProgress([
        { status: "completed" },
        { status: "in_progress" },
        { status: "pending" },
        { status: "pending" },
      ]),
    ).toBe(38);
  });

  it("does not reward blocked milestones", () => {
    expect(computeProjectProgress([{ status: "blocked" }, { status: "completed" }])).toBe(
      50,
    );
  });
});

describe("nextMilestone", () => {
  it("returns the first unfinished milestone in position order", () => {
    const result = nextMilestone([
      { title: "third", status: "pending" as const, position: 3 },
      { title: "first", status: "completed" as const, position: 1 },
      { title: "second", status: "in_progress" as const, position: 2 },
    ]);

    expect(result?.title).toBe("second");
  });

  it("returns null when all milestones are finished", () => {
    expect(
      nextMilestone([
        { status: "completed" as const, position: 1 },
        { status: "approved" as const, position: 2 },
      ]),
    ).toBeNull();
  });
});

describe("templateForService", () => {
  it("selects a service-specific template", () => {
    expect(templateForService("Website Development")[0]?.title).toBe("Order received");
    expect(templateForService("AI Solution").map((item) => item.title)).toContain(
      "Security review",
    );
  });

  it("falls back to the generic template for unknown services", () => {
    expect(templateForService("Consulting")[0]?.title).toBe("Discovery");
  });
});

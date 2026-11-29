import { describe, expect, it } from "vitest";

import {
  clampPercent,
  formatCurrency,
  initials,
  slugify,
  toDate,
} from "@/lib/format";

describe("format helpers", () => {
  it("formats currency and handles missing values", () => {
    expect(formatCurrency(1200)).toBe("$1,200.00");
    expect(formatCurrency("12500.50")).toBe("$12,500.50");
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency("not-a-number")).toBe("—");
  });

  it("clamps percentages into a safe range", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(42.4)).toBe(42);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
  });

  it("creates stable agent ids", () => {
    expect(slugify("  Content Strategist  ")).toBe("content-strategist");
    expect(slugify("AI Solutions & Automation")).toBe("ai-solutions-automation");
    expect(slugify("!!!")).toBe("");
  });

  it("derives initials and parses dates", () => {
    expect(initials("Ava Chen")).toBe("AC");
    expect(initials("Nexa")).toBe("N");
    expect(toDate("2026-11-29T00:00:00.000Z")?.getUTCFullYear()).toBe(2026);
    expect(toDate("nope")).toBeNull();
  });
});

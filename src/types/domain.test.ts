import { describe, expect, it } from "vitest";

import { canTransitionTask, TASK_STATUSES, type TaskStatus } from "@/types/domain";

describe("task state machine", () => {
  it("allows the documented forward path", () => {
    expect(canTransitionTask("backlog", "assigned")).toBe(true);
    expect(canTransitionTask("assigned", "running")).toBe(true);
    expect(canTransitionTask("running", "completed")).toBe(true);
    expect(canTransitionTask("running", "awaiting_approval")).toBe(true);
  });

  it("rejects transitions out of terminal states", () => {
    expect(canTransitionTask("completed", "running")).toBe(false);
    expect(canTransitionTask("cancelled", "pending")).toBe(false);
  });

  it("never allows an undefined transition for any status", () => {
    for (const status of TASK_STATUSES) {
      // A transition to an unknown status is never accepted.
      expect(canTransitionTask(status, "unknown" as TaskStatus)).toBe(false);
    }
  });

  it("keeps failed tasks recoverable but not silently completed", () => {
    expect(canTransitionTask("failed", "pending")).toBe(true);
    expect(canTransitionTask("failed", "completed")).toBe(false);
  });
});

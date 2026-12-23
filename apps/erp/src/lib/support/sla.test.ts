import { describe, expect, it } from "vitest";
import {
  addJakartaBusinessHours,
  isSupportOverdue,
  priorityForImpact,
  supportResponseDueAt,
} from "./sla";

describe("support SLA", () => {
  it("maps structured impact to the automatic P1/P2/P3 priority", () => {
    expect(priorityForImpact("critical")).toBe("P1");
    expect(priorityForImpact("blocked")).toBe("P2");
    expect(priorityForImpact("question")).toBe("P3");
    expect(priorityForImpact("unknown")).toBeNull();
  });

  it("adds hours inside Jakarta business hours", () => {
    // Wednesday 09:00 WIB -> Wednesday 13:00 WIB.
    expect(addJakartaBusinessHours(new Date("2026-12-23T02:00:00.000Z"), 4).toISOString()).toBe(
      "2026-12-23T06:00:00.000Z",
    );
  });

  it("pauses at 17:00 WIB and resumes Monday morning", () => {
    // Friday 16:00 WIB + 4 business hours = 1h Friday + 3h Monday.
    expect(addJakartaBusinessHours(new Date("2026-12-25T09:00:00.000Z"), 4).toISOString()).toBe(
      "2026-12-28T05:00:00.000Z",
    );
  });

  it("starts the clock at the next opening when created after hours", () => {
    // Friday 17:30 WIB -> Monday 09:00 WIB, then 4h -> Monday 13:00 WIB.
    expect(addJakartaBusinessHours(new Date("2026-12-25T10:30:00.000Z"), 4).toISOString()).toBe(
      "2026-12-28T06:00:00.000Z",
    );
  });

  it("uses 4h for P1, 8h for P2 and 16h for P3", () => {
    const start = new Date("2026-12-23T03:00:00.000Z"); // Wednesday 10:00 WIB.
    expect(supportResponseDueAt(start, "P1").toISOString()).toBe("2026-12-23T07:00:00.000Z");
    expect(supportResponseDueAt(start, "P2").toISOString()).toBe("2026-12-24T03:00:00.000Z");
    expect(supportResponseDueAt(start, "P3").toISOString()).toBe("2026-12-25T03:00:00.000Z");
  });

  it("flags only unanswered unresolved tickets after the due time", () => {
    const now = new Date("2026-12-23T07:00:01.000Z");
    const base = { responseDueAt: new Date("2026-12-23T07:00:00.000Z") };
    expect(isSupportOverdue({ ...base, firstResponseAt: null, status: "open" }, now)).toBe(true);
    expect(isSupportOverdue({ ...base, firstResponseAt: new Date(), status: "open" }, now)).toBe(false);
    expect(isSupportOverdue({ ...base, firstResponseAt: null, status: "resolved" }, now)).toBe(false);
  });
});

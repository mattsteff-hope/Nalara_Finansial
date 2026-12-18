import { describe, expect, it } from "vitest";
import { dateTimeWireSerializer, SCALAR_DATE_TIME_OIDS } from "./serializers";

describe("dateTimeWireSerializer", () => {
  it("converts a raw Date to an ISO string before postgres.js binds it", () => {
    const date = new Date("2026-12-11T17:00:00.000Z");
    expect(dateTimeWireSerializer(date)).toBe("2026-12-11T17:00:00.000Z");
  });

  it("passes strings already encoded by Drizzle columns through unchanged", () => {
    expect(dateTimeWireSerializer("2026-12-11T17:00:00.000Z")).toBe("2026-12-11T17:00:00.000Z");
    expect(dateTimeWireSerializer("2026-12-11")).toBe("2026-12-11");
  });

  it("leaves null/undefined to postgres.js null handling", () => {
    expect(dateTimeWireSerializer(null)).toBeNull();
    expect(dateTimeWireSerializer(undefined)).toBeUndefined();
  });

  it("covers the scalar date/time OIDs Drizzle replaces", () => {
    expect([...SCALAR_DATE_TIME_OIDS]).toEqual(["1082", "1083", "1114", "1184"]);
  });
});

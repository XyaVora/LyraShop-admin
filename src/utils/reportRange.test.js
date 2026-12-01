import { describe, expect, it } from "vitest";
import { vietnamDate, reportRange, rangeError } from "./reportRange.js";

describe("report calendar ranges", () => {
  it("uses Vietnamese midnight and includes both end dates across months and leap days", () => {
    const midnight = new Date("2024-03-01T17:00:00Z");
    expect(vietnamDate(new Date("2024-03-01T16:59:59Z"))).toBe("2024-03-01");
    expect(vietnamDate(midnight)).toBe("2024-03-02");
    expect(reportRange(3, midnight)).toEqual({ from: "2024-02-29", to: "2024-03-02" });
    expect(reportRange(1, midnight)).toEqual({ from: "2024-03-02", to: "2024-03-02" });
  });
  it("rejects missing, impossible, reversed, unsupported and oversized ranges", () => {
    for (const [from, to] of [["", "2026-01-01"], ["2026-02-30", "2026-03-01"],
      ["2026-03-02", "2026-03-01"], ["2026-01-01", "2027-01-02"], ["1969-12-31", "1970-01-01"]]) {
      expect(rangeError({ from, to })).not.toBe("");
    }
    expect(rangeError({ from: "2024-01-01", to: "2024-12-31" })).toBe("");
  });
});

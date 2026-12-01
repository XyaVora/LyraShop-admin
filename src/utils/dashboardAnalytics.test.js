import { describe, expect, it } from "vitest";
import { chartPoints, percentageChange } from "./dashboardAnalytics.js";

describe("dashboard chart and trends", () => {
  it("does not invent a percentage for missing or zero baseline data", () => {
    expect(percentageChange(10, 0)).toBeNull();
    expect(percentageChange(Number.NaN, 10)).toBeNull();
    expect(percentageChange(10, Number.NaN)).toBeNull();
  });
  it("shows increases, decreases and a zero current total", () => {
    expect(percentageChange(200, 100)).toBe(1);
    expect(percentageChange(100, 200)).toBe(-0.5);
    expect(percentageChange(0, 100)).toBe(-1);
  });
  it("preserves server dates and scales daily revenue", () => {
    expect(chartPoints([{ date: "2026-11-29", revenue: 0 }, { date: "2026-11-30", revenue: 10 }], 100, 50)).toEqual([
      { date: "2026-11-29", revenue: 0, x: 0, y: 50 },
      { date: "2026-11-30", revenue: 10, x: 100, y: 0 }
    ]);
  });
  it("supports empty, one-day and zero-revenue reports without invalid coordinates", () => {
    expect(chartPoints([])).toEqual([]);
    expect(chartPoints([{ revenue: 0 }], 100, 50)).toEqual([{ revenue: 0, x: 0, y: 50 }]);
    expect(chartPoints([{ revenue: 20 }], 100, 50)).toEqual([{ revenue: 20, x: 0, y: 0 }]);
  });
});

import { describe, expect, it } from "vitest";
import { averagePace, headlineDistance, isPartial, slowestSplit } from "../../src/lib/splits";
import type { Split } from "../../src/lib/types";

const mile = 1609.344;
const split = (index: number, pace: number | null, distance = mile): Split => ({
  index,
  distance,
  seconds: pace === null ? null : (pace * distance) / mile,
  paceSecPerUnit: pace,
  gain: 0,
});

describe("splits", () => {
  it("detects a partial trailing split", () => {
    expect(isPartial(split(27, 500, 0.2 * mile), "mi")).toBe(true);
    expect(isPartial(split(1, 500), "mi")).toBe(false);
  });

  it("finds the slowest complete split and ignores the partial one", () => {
    const splits = [split(1, 500), split(2, 560), split(3, 510), split(4, 900, 0.2 * mile)];
    expect(slowestSplit(splits, "mi")).toBe(2);
  });

  it("returns null without timestamps", () => {
    expect(slowestSplit([split(1, null), split(2, null)], "mi")).toBeNull();
  });

  it("headlines the official distance when known", () => {
    const base = {
      distanceM: 42_480,
      movingSec: 1,
      elapsedSec: 1,
      gainM: 0,
      maxEleM: null,
      date: null,
      hasTime: true,
      hasEle: true,
    };
    expect(headlineDistance({ ...base, officialM: 42_195 })).toBe(42_195);
    expect(headlineDistance({ ...base, officialM: null })).toBe(42_480);
  });

  it("computes average pace", () => {
    expect(averagePace(42_195, 13_267, "mi")).toBeCloseTo(506, 0);
    expect(averagePace(42_195, null, "mi")).toBeNull();
  });
});

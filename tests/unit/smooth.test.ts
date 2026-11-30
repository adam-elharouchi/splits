import { describe, expect, it } from "vitest";
import { clampToPercentiles, normalize, percentile, rollingMedian } from "../../src/lib/gpx/smooth";

describe("rollingMedian", () => {
  it("removes a single spike with a 7-point window", () => {
    const xs = [10, 10, 10, 90, 10, 10, 10];
    expect(rollingMedian(xs, 7)[3]).toBe(10);
  });

  it("shrinks the window at the edges", () => {
    expect(rollingMedian([1, 2, 3, 4, 5], 3)).toEqual([1.5, 2, 3, 4, 4.5]);
  });

  it("skips nulls and returns null when a window has no values", () => {
    expect(rollingMedian([null, null, null], 3)).toEqual([null, null, null]);
    expect(rollingMedian([1, null, 3], 3)[1]).toBe(2);
  });
});

describe("percentile", () => {
  it("interpolates linearly", () => {
    expect(percentile([0, 10], 0.5)).toBe(5);
    expect(percentile([1, 2, 3, 4, 5], 0.25)).toBe(2);
  });

  it("returns NaN for empty input", () => {
    expect(percentile([], 0.5)).toBeNaN();
  });
});

describe("clampToPercentiles", () => {
  it("clamps a GPS spike to the 95th percentile", () => {
    const xs = [...Array.from({ length: 99 }, () => 0.3), 40];
    const { values, hi } = clampToPercentiles(xs);
    expect(Math.max(...values)).toBe(hi);
    expect(hi).toBeLessThan(1);
  });
});

describe("normalize", () => {
  it("maps lo..hi onto 0..1", () => {
    expect(normalize([2, 3, 4], 2, 4)).toEqual([0, 0.5, 1]);
  });

  it("maps a flat band to 0.5 without NaN", () => {
    expect(normalize([5, 5, 5], 5, 5)).toEqual([0.5, 0.5, 0.5]);
  });
});

import { describe, expect, it } from "vitest";
import {
  clampToPercentiles,
  normalize,
  percentile,
  quintileBuckets,
  rollingMedian,
} from "../../src/lib/gpx/smooth";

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

describe("quintileBuckets", () => {
  it("splits a spread series into five equal fifths, slowest = 4", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1);
    const b = quintileBuckets(xs);
    for (let q = 0; q < 5; q++) expect(b.filter((v) => v === q)).toHaveLength(20);
    expect(b[0]).toBe(0);
    expect(b[99]).toBe(4);
  });

  it("puts every value in the middle bucket when all paces are equal", () => {
    expect(quintileBuckets([0.3, 0.3, 0.3, 0.3])).toEqual([2, 2, 2, 2]);
  });

  it("keeps order: a slower pace never gets a thinner bucket", () => {
    const xs = [0.31, 0.29, 0.4, 0.35, 0.3, 0.33, 0.5, 0.28, 0.36, 0.32];
    const b = quintileBuckets(xs);
    const pairs = xs.map((x, i) => [x, b[i] ?? 0] as const).sort((p, q) => p[0] - q[0]);
    pairs
      .slice(1)
      .forEach(([, bucket], i) => expect(bucket).toBeGreaterThanOrEqual(pairs[i]?.[1] ?? 0));
  });

  it("works on the clamped series, so a GPS spike lands in the slowest fifth, not beyond", () => {
    const raw = [...Array.from({ length: 99 }, (_, i) => 0.3 + i * 0.001), 40];
    const { values } = clampToPercentiles(raw);
    const b = quintileBuckets(values);
    expect(b[99]).toBe(4);
    expect(Math.max(...b)).toBe(4);
  });
});

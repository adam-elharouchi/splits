import { describe, expect, it } from "vitest";
import type { XY } from "../../src/lib/geo/project";
import { bucketOf, strokeRuns, thinIndices, widthFor } from "../../src/lib/geo/segments";

const range = { min: 3, max: 14 };
const straight = (n: number, step = 10): XY[] => Array.from({ length: n }, (_, i) => [i * step, 0]);

describe("bucketOf / widthFor", () => {
  it("clamps out-of-range and non-finite input", () => {
    expect(bucketOf(-3, 8)).toBe(0);
    expect(bucketOf(40, 8)).toBe(7);
    expect(bucketOf(Number.NaN, 8)).toBe(4);
  });

  it("maps buckets onto the width range end to end", () => {
    expect(widthFor(0, range, 8)).toBe(3);
    expect(widthFor(7, range, 8)).toBe(14);
  });
});

describe("thinIndices", () => {
  it("drops points closer than minGap but keeps both ends", () => {
    const xy: XY[] = [
      [0, 0],
      [0.5, 0],
      [1, 0],
      [2, 0],
      [2.1, 0],
    ];
    expect(thinIndices(xy, 1.5)).toEqual([0, 3, 4]);
  });
});

describe("strokeRuns", () => {
  it("never exceeds the width range, even for a spike", () => {
    const pace = Array.from({ length: 50 }, (_, i) => (i === 25 ? 40 : i / 49));
    for (const run of strokeRuns(straight(50), pace, range)) {
      expect(run.width).toBeGreaterThanOrEqual(range.min);
      expect(run.width).toBeLessThanOrEqual(range.max);
    }
  });

  it("draws one uniform mid-width run without pace", () => {
    const runs = strokeRuns(straight(20), null, range);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.width).toBe(8.5);
  });

  it("merges a short blip into its neighbors", () => {
    const pace = [0, 0, 0, 0, 1, 0, 0, 0, 0];
    const runs = strokeRuns(straight(9), pace, range);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.width).toBe(3);
  });

  it("splits sustained pace changes and shares boundary points", () => {
    const pace = [...Array(10).fill(0), ...Array(10).fill(1)];
    const runs = strokeRuns(straight(20), pace, range);
    expect(runs.map((r) => r.width)).toEqual([3, 14]);
    expect(runs[0]?.to).toBe(runs[1]?.from);
    expect(runs[1]?.to).toBe(19);
  });

  it("returns no runs for fewer than two points", () => {
    expect(strokeRuns([[0, 0]], [0], range)).toEqual([]);
  });
});

describe("strokeRuns with stepped widths", () => {
  const steps = [3, 5, 8, 11, 15];

  it("maps quintile buckets straight onto the five widths", () => {
    const pace = [...Array(10).fill(0), ...Array(10).fill(0.5), ...Array(10).fill(1)];
    const runs = strokeRuns(straight(30), pace, steps);
    expect(runs.map((r) => r.width)).toEqual([3, 8, 15]);
  });

  it("draws a uniform middle width without pace", () => {
    expect(strokeRuns(straight(10), null, steps)[0]?.width).toBe(8);
  });

  it("draws a uniform middle width when every pace is equal", () => {
    const runs = strokeRuns(straight(10), Array(10).fill(0.5), steps);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.width).toBe(8);
  });
});

describe("medianFilter (bucket smoothing)", () => {
  it("removes short flickers without shifting long steps", async () => {
    const { medianFilter } = await import("../../src/lib/geo/segments");
    const flicker = [0, 0, 0, 4, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 2];
    expect(medianFilter(flicker, 5)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 2]);
  });

  it("does not drag an early width down the route (no chaining)", () => {
    // 40 slow points, then alternating fast/slow noise, then 40 fast points
    const pace = [
      ...Array(40).fill(1),
      ...Array.from({ length: 20 }, (_, i) => (i % 2 ? 1 : 0)),
      ...Array(40).fill(0),
    ];
    const runs = strokeRuns(straight(100), pace, [3, 5, 8, 11, 15]);
    expect(runs[0]?.width).toBe(15);
    expect(runs[runs.length - 1]?.width).toBe(3);
  });
});

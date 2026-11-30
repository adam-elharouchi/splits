// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  computeSplits,
  indexAtDistance,
  movingClock,
  paceSeries,
  pointAtDistance,
  segmentIds,
} from "../../src/lib/gpx/metrics";
import { parseGpx } from "../../src/lib/gpx/parse";
import { rollingMedian } from "../../src/lib/gpx/smooth";
import { cases } from "../helpers/makeGpx";

const MILE = 1609.344;

describe("distance lookups", () => {
  const t = parseGpx(cases.meridian4());

  it("finds the first point at or past a distance", () => {
    expect(indexAtDistance(t.points, 0)).toBe(0);
    expect(indexAtDistance(t.points, 1200)).toBe(2);
    expect(indexAtDistance(t.points, 1e9)).toBe(3);
  });

  it("interpolates positions", () => {
    const half = pointAtDistance(t.points, (t.points[1]?.dist ?? 0) / 2);
    expect(half.lat).toBeCloseTo(0.005, 6);
  });

  it("labels segments", () => {
    expect(segmentIds(5, [0, 3])).toEqual([0, 0, 0, 1, 1]);
  });
});

describe("movingClock", () => {
  it("excludes the pause between segments", () => {
    const t = parseGpx(cases.multiSeg());
    const clock = movingClock(t.points, t.segmentStarts);
    // 2 km at 0.3 s/m = 600 s; the 10-minute pause never counts
    expect(clock?.[clock.length - 1]).toBeCloseTo(600, 0);
  });

  it("is null without timestamps", () => {
    const t = parseGpx(cases.noTime());
    expect(movingClock(t.points, t.segmentStarts)).toBeNull();
  });
});

describe("paceSeries", () => {
  it("reads a constant pace exactly", () => {
    const t = parseGpx(cases.noEle());
    const clock = movingClock(t.points, t.segmentStarts) ?? [];
    const pace = paceSeries(t.points, t.segmentStarts, clock);
    for (const p of pace) expect(p).toBeCloseTo(0.3, 3);
  });

  it("never mixes points across a segment gap", () => {
    const t = parseGpx(cases.multiSeg());
    const clock = movingClock(t.points, t.segmentStarts) ?? [];
    const pace = paceSeries(t.points, t.segmentStarts, clock);
    // the 100 m jump would make pace look much faster if the window crossed it
    for (const p of pace) expect(p).toBeCloseTo(0.3, 2);
  });

  it("turns a GPS spike into an outlier the clamp can catch", () => {
    const t = parseGpx(cases.spike());
    const clock = movingClock(t.points, t.segmentStarts) ?? [];
    const pace = paceSeries(t.points, t.segmentStarts, clock);
    expect(Math.min(...pace)).toBeLessThan(0.1);
  });
});

describe("computeSplits", () => {
  it("makes 10 one-mile splits at 8:00 from a 10-mile run", () => {
    const t = parseGpx(cases.straight10mi());
    const clock = movingClock(t.points, t.segmentStarts);
    const splits = computeSplits(
      t.points,
      clock,
      t.points.map(() => null),
      "mi",
    );
    expect(splits).toHaveLength(10);
    for (const s of splits) {
      expect(s.distance).toBeCloseTo(MILE, 0);
      expect(s.paceSecPerUnit).toBeCloseTo(480, 0);
    }
  });

  it("ends with a partial split in km", () => {
    const t = parseGpx(cases.straight10mi());
    const splits = computeSplits(
      t.points,
      null,
      t.points.map(() => null),
      "km",
    );
    expect(splits).toHaveLength(17);
    expect(splits[16]?.distance).toBeCloseTo(10 * MILE - 16_000, 0);
    expect(splits[16]?.seconds).toBeNull();
  });

  it("puts the climb's gain in km 3 only", () => {
    const t = parseGpx(cases.climb());
    const eles = rollingMedian(
      t.points.map((p) => p.ele),
      7,
    );
    const gains = computeSplits(t.points, null, eles, "km").map((s) => Math.round(s.gain));
    expect(gains[2]).toBeGreaterThanOrEqual(29);
    expect(gains[0]).toBe(0);
    expect(gains[1]).toBeLessThanOrEqual(1);
    expect(gains[3]).toBeLessThanOrEqual(1);
    expect(gains[4]).toBe(0);
  });
});

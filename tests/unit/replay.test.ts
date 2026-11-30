// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { parseGpx } from "../../src/lib/gpx/parse";
import { buildPosterData } from "../../src/lib/pipeline";
import {
  clockAt,
  currentPlace,
  indexAt,
  markersPassed,
  paceAt,
  replayTimeline,
} from "../../src/lib/replay";
import { cases } from "../helpers/makeGpx";

const poster = (gpx: string, units: "mi" | "km" = "km") => {
  const r = buildPosterData(parseGpx(gpx), { units, trimM: 480 });
  if (!r.ok) throw new Error("expected ok");
  return r.poster;
};

describe("replay timeline", () => {
  it("runs on the race clock, so the trimmed start still counts", () => {
    const p = poster(cases.noEle()); // 2 km at 0.3 s/m
    const tl = replayTimeline(p.points, p.stats);
    expect(tl.hasTime).toBe(true);
    expect(tl.start).toBeCloseTo(480 * 0.3, 3);
    expect(tl.end).toBeCloseTo((2000 - 480) * 0.3, 3);
  });

  it("falls back to distance without timestamps", () => {
    const p = poster(cases.noTime());
    const tl = replayTimeline(p.points, p.stats);
    expect(tl.hasTime).toBe(false);
    expect(tl.start).toBe(0);
    expect(tl.end).toBeCloseTo(p.points[p.points.length - 1]?.dist ?? 0, 6);
  });

  it("finds the point for a clock value and maps progress to the clock", () => {
    const tl = { t: [0, 10, 20, 30], start: 0, end: 30, hasTime: true };
    expect(indexAt(tl, -5)).toBe(0);
    expect(indexAt(tl, 15)).toBe(1);
    expect(indexAt(tl, 20)).toBe(2);
    expect(indexAt(tl, 99)).toBe(3);
    expect(clockAt(tl, 0.5)).toBe(15);
    expect(clockAt(tl, 2)).toBe(30);
  });

  it("reads the current pace", () => {
    const p = poster(cases.noEle());
    const tl = replayTimeline(p.points, p.stats);
    expect(paceAt(p.points, tl, 100, "km")).toBeCloseTo(300, 0); // 5:00 /km
    expect(paceAt(p.points, tl, 0, "km")).toBeNull();
  });

  it("reveals split markers as they are passed", () => {
    const p = poster(cases.climb()); // 5 km
    expect(markersPassed(p.markers, p.offsetM, 0, "km").map((m) => m.index)).toEqual([]);
    expect(markersPassed(p.markers, p.offsetM, 1600, "km").map((m) => m.index)).toEqual([1, 2]);
  });

  it("tracks the place behind the runner", () => {
    expect(currentPlace([10, 50, 90], 5)).toBe(-1);
    expect(currentPlace([10, 50, 90], 60)).toBe(1);
  });
});

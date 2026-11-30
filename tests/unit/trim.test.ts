// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { haversine } from "../../src/lib/gpx/metrics";
import { parseGpx } from "../../src/lib/gpx/parse";
import { trimByDistance } from "../../src/lib/gpx/trim";
import { cases } from "../helpers/makeGpx";

const track = parseGpx(cases.noEle()); // 2 km straight line, a point every 10 m
const total = track.points[track.points.length - 1]?.dist ?? 0;

describe("trimByDistance", () => {
  it("keeps everything with zero trim", () => {
    const r = trimByDistance(track.points, track.segmentStarts, 0, 0);
    expect(r.ok && r.points.length).toBe(track.points.length);
  });

  it("cuts exactly 480 m from each end and rebases distance", () => {
    const r = trimByDistance(track.points, track.segmentStarts, 483, 487);
    if (!r.ok) throw new Error("expected ok");
    const first = r.points[0];
    const last = r.points[r.points.length - 1];
    expect(first?.dist).toBe(0);
    expect(last?.dist).toBeCloseTo(total - 483 - 487, 6);
    const origin = track.points[0];
    const end = track.points[track.points.length - 1];
    if (!origin || !end || !first || !last) throw new Error("missing points");
    expect(haversine(origin, first)).toBeCloseTo(483, 0);
    expect(haversine(end, last)).toBeCloseTo(487, 0);
  });

  it("never keeps an original point within the trim distance (privacy)", () => {
    const trimM = 480;
    const r = trimByDistance(track.points, track.segmentStarts, trimM, trimM);
    if (!r.ok) throw new Error("expected ok");
    const origin = track.points[0];
    const end = track.points[track.points.length - 1];
    if (!origin || !end) throw new Error("missing points");
    for (const p of r.points) {
      expect(haversine(origin, p)).toBeGreaterThanOrEqual(trimM - 0.01);
      expect(haversine(end, p)).toBeGreaterThanOrEqual(trimM - 0.01);
    }
  });

  it("interpolates time at the cut points", () => {
    const r = trimByDistance(track.points, track.segmentStarts, 485, 0);
    if (!r.ok) throw new Error("expected ok");
    const t0 = track.points[0]?.time?.getTime() ?? 0;
    expect(((r.points[0]?.time?.getTime() ?? 0) - t0) / 1000).toBeCloseTo(485 * 0.3, 3);
  });

  it("remaps segment starts", () => {
    const multi = parseGpx(cases.multiSeg());
    const r = trimByDistance(multi.points, multi.segmentStarts, 300, 300);
    if (!r.ok) throw new Error("expected ok");
    expect(r.segmentStarts).toHaveLength(2);
    const second = r.segmentStarts[1] ?? 0;
    const src = r.sourceIndex[second];
    expect(src).toBe(multi.segmentStarts[1]);
  });

  it("reports a route shorter than the trim", () => {
    expect(trimByDistance(track.points, track.segmentStarts, 1000, 1000)).toEqual({
      ok: false,
      reason: "too-short",
    });
  });
});

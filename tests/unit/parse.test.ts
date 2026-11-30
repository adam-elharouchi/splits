// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GpxError, parseGpx } from "../../src/lib/gpx/parse";
import { cases, makeGpx, meridian } from "../helpers/makeGpx";

const within = (actual: number, expected: number, tol = 0.005) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThanOrEqual(tol);

describe("parseGpx", () => {
  it("reads track points with cumulative distance", () => {
    const t = parseGpx(cases.meridian4());
    expect(t.points).toHaveLength(4);
    expect(t.points[0]?.dist).toBe(0);
    within(t.points[3]?.dist ?? 0, 3335.85);
  });

  it("reads points across all segments and records segment starts", () => {
    const t = parseGpx(cases.multiSeg());
    expect(t.segmentStarts).toEqual([0, 101]);
    // 1 km + 100 m jump + 1 km
    within(t.points[t.points.length - 1]?.dist ?? 0, 2100);
  });

  it("falls back to route points when there are no track points", () => {
    const t = parseGpx(cases.rteOnly());
    expect(t.points).toHaveLength(3);
    expect(t.name).toBe("Planned route");
  });

  it("prefers track points over route points", () => {
    const t = parseGpx(cases.trkAndRte());
    expect(t.points.every((p) => p.lat < 1)).toBe(true);
  });

  it("works with and without the GPX namespace", () => {
    expect(parseGpx(cases.unNamespaced()).points).toHaveLength(3);
    expect(parseGpx(cases.meridian4()).points).toHaveLength(4);
  });

  it("drops invalid points and consecutive duplicates", () => {
    const t = parseGpx(cases.junk());
    expect(t.points.map((p) => p.lat)).toEqual([42, 42.001, 42.002]);
    expect(t.points[2]?.ele).toBeNull();
    expect(t.points[2]?.time).toBeNull();
  });

  it("reports missing time and elevation", () => {
    const noTime = parseGpx(cases.noTime());
    expect(noTime.hasTime).toBe(false);
    expect(noTime.hasEle).toBe(true);
    const noEle = parseGpx(cases.noEle());
    expect(noEle.hasEle).toBe(false);
    expect(noEle.hasTime).toBe(true);
  });

  it("reads the track name", () => {
    expect(parseGpx(makeGpx({ segments: [meridian(2)], name: "Boston Marathon" })).name).toBe(
      "Boston Marathon",
    );
  });

  it("throws a typed error for malformed XML", () => {
    expect(() => parseGpx(cases.malformed())).toThrowError(GpxError);
    try {
      parseGpx(cases.malformed());
    } catch (e) {
      expect(e instanceof GpxError && e.code).toBe("malformed");
    }
  });

  it("throws a typed error when there are no usable points", () => {
    try {
      parseGpx(cases.empty());
      expect.unreachable();
    } catch (e) {
      expect(e instanceof GpxError && e.code).toBe("empty");
    }
  });
});

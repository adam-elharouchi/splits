import { describe, expect, it } from "vitest";
import {
  formatDegrees,
  formatScale,
  graticuleLines,
  graticuleStep,
} from "../../src/lib/geo/graticule";
import { fitMap } from "../../src/lib/geo/project";
import { haversine } from "../../src/lib/gpx/metrics";
import { elevationProfile } from "../../src/lib/profile";
import type { TrackPoint } from "../../src/lib/types";

describe("graticule", () => {
  it("picks the finest step with at most maxLines lines", () => {
    expect(graticuleStep(42.22, 42.36, 6)).toBeCloseTo(2 / 60, 9); // 0.14° → 2′ (4 lines)
    expect(graticuleStep(-71.52, -71.07, 6)).toBeCloseTo(5 / 60, 9); // 0.45° → 5′
  });

  it("lists multiples of the step strictly inside the range", () => {
    expect(graticuleLines(42.2, 42.5, 0.1)).toEqual([42.3, 42.4]);
    expect(graticuleLines(-71.5, -71.05, 0.25)).toEqual([-71.25]);
  });

  it("formats degrees and minutes with hemisphere", () => {
    expect(formatDegrees(42 + 20 / 60, "lat")).toBe("42°20′N");
    expect(formatDegrees(-(71 + 5 / 60), "lon")).toBe("71°05′W");
    expect(formatDegrees(-33.999999, "lat")).toBe("34°00′S");
  });

  it("rounds scales to two significant figures", () => {
    expect(formatScale(63_214)).toBe("1:63 000");
    expect(formatScale(1_249)).toBe("1:1 200");
  });
});

describe("fitMap", () => {
  const route = [
    { lat: 42.23, lon: -71.52 },
    { lat: 42.35, lon: -71.08 },
  ];
  const frame = { x: 100, y: 100, width: 1000, height: 600 };
  const map = fitMap(route, frame);

  it("inverts its own projection", () => {
    const back = map.invert(map.project({ lat: 42.3, lon: -71.3 }));
    expect(back?.lat).toBeCloseTo(42.3, 6);
    expect(back?.lon).toBeCloseTo(-71.3, 6);
  });

  it("reports a ground scale consistent with the route length", () => {
    const [ax, ay] = map.project({ lat: 42.29, lon: -71.52 });
    const [bx, by] = map.project({ lat: 42.29, lon: -71.08 });
    const units = Math.hypot(bx - ax, by - ay);
    const meters = haversine({ lat: 42.29, lon: -71.52 }, { lat: 42.29, lon: -71.08 });
    expect((units * map.metersPerUnit(42.29)) / meters).toBeCloseTo(1, 2);
  });
});

describe("elevationProfile", () => {
  const frame = { x: 0, y: 0, width: 100, height: 50 };
  const pt = (dist: number, ele: number | null): TrackPoint => ({
    lat: 0,
    lon: 0,
    ele,
    time: null,
    dist,
  });

  it("maps min elevation to the baseline and max to the top", () => {
    const p = elevationProfile([pt(0, 10), pt(500, 60), pt(1000, 10)], frame);
    expect(p?.min).toBe(10);
    expect(p?.max).toBe(60);
    expect(p?.line[0]?.[1]).toBeCloseTo(50);
    expect(p?.line[50]?.[1]).toBeCloseTo(0);
    expect(p?.line).toHaveLength(101);
  });

  it("draws hachures from the baseline up to the curve", () => {
    const p = elevationProfile([pt(0, 10), pt(1000, 60)], frame, 10);
    expect(p?.hachures).toHaveLength(11);
    const last = p?.hachures[10];
    expect(last?.[0][1]).toBe(50);
    expect(last?.[1][1]).toBeCloseTo(0);
  });

  it("returns null without elevation", () => {
    expect(elevationProfile([pt(0, null), pt(1000, null)], frame)).toBeNull();
  });
});

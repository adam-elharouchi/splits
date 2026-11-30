import { describe, expect, it } from "vitest";
import { gainBetween, haversine } from "../../src/lib/gpx/metrics";

const within = (actual: number, expected: number, tol = 0.005) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThanOrEqual(tol);

describe("haversine", () => {
  it("measures 0.01° along a meridian as ~1111.95 m", () => {
    within(haversine({ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }), 1111.95);
  });

  it("measures 3 steps of 0.01° as ~3335.85 m", () => {
    const pts = [0, 0.01, 0.02, 0.03].map((lat) => ({ lat, lon: -71 }));
    const total = pts.slice(1).reduce((s, p, i) => s + haversine(pts[i] ?? p, p), 0);
    within(total, 3335.85);
  });

  it("measures 1° of longitude on the equator as ~111.195 km", () => {
    within(haversine({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }), 111_195);
  });

  it("is zero for identical points and symmetric", () => {
    const a = { lat: 42.35, lon: -71.08 };
    const b = { lat: 42.23, lon: -71.52 };
    expect(haversine(a, a)).toBe(0);
    expect(haversine(a, b)).toBeCloseTo(haversine(b, a), 6);
  });
});

describe("gainBetween", () => {
  it("sums climbs and ignores descents", () => {
    expect(gainBetween([10, 15, 12, 20], 0, 3)).toBe(13);
  });

  it("ignores sub-meter jitter", () => {
    const jitter = Array.from({ length: 200 }, (_, i) => 50 + (i % 2 ? 0.6 : -0.3));
    expect(gainBetween(jitter, 0, jitter.length - 1)).toBe(0);
  });

  it("still counts a slow steady climb made of sub-meter steps", () => {
    const ramp = Array.from({ length: 101 }, (_, i) => i * 0.3); // 30 m total
    expect(gainBetween(ramp, 0, 100)).toBeCloseTo(30, 0);
  });

  it("skips nulls and respects the index range", () => {
    expect(gainBetween([0, null, 5, 10, 100], 0, 3)).toBe(10);
  });
});

import { describe, expect, it } from "vitest";
import { fitProjection, type Rect } from "../../src/lib/geo/project";

const frame: Rect = { x: 100, y: 200, width: 800, height: 500 };
const route = [
  { lat: 42.23, lon: -71.52 },
  { lat: 42.3, lon: -71.3 },
  { lat: 42.35, lon: -71.08 },
];

describe("fitProjection", () => {
  it("keeps every point inside the frame", () => {
    const project = fitProjection(route, frame);
    for (const p of route) {
      const [x, y] = project(p);
      expect(x).toBeGreaterThanOrEqual(frame.x - 1e-6);
      expect(x).toBeLessThanOrEqual(frame.x + frame.width + 1e-6);
      expect(y).toBeGreaterThanOrEqual(frame.y - 1e-6);
      expect(y).toBeLessThanOrEqual(frame.y + frame.height + 1e-6);
    }
  });

  it("fills the limiting dimension of the frame", () => {
    const project = fitProjection(route, frame);
    const xs = route.map((p) => project(p)[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(frame.width, 0);
  });

  it("puts north up", () => {
    const project = fitProjection(route, frame);
    const south = project({ lat: 42.23, lon: -71.3 });
    const north = project({ lat: 42.35, lon: -71.3 });
    expect(north[1]).toBeLessThan(south[1]);
  });

  it("projects degenerate routes to the frame center without NaN", () => {
    const center = [frame.x + frame.width / 2, frame.y + frame.height / 2];
    expect(fitProjection([], frame)({ lat: 1, lon: 1 })).toEqual(center);
    const same = [route[0], route[0]].filter((p) => p !== undefined);
    expect(fitProjection(same, frame)({ lat: 42.23, lon: -71.52 })).toEqual(center);
  });
});

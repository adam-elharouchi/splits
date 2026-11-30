import { describe, expect, it } from "vitest";
import {
  boxAround,
  layoutLabels,
  layoutMarkers,
  nearestIndex,
  normalAt,
} from "../../src/lib/geo/labels";
import type { XY } from "../../src/lib/geo/project";

const horizontal: XY[] = Array.from({ length: 10 }, (_, i) => [i * 10, 50]);

describe("nearestIndex", () => {
  it("finds the closest point", () => {
    expect(nearestIndex(horizontal, [41, 60])).toBe(4);
  });

  it("returns -1 for an empty route", () => {
    expect(nearestIndex([], [0, 0])).toBe(-1);
  });
});

describe("normalAt", () => {
  it("points up for side 1 and down for side -1 on a horizontal route", () => {
    const up = normalAt(horizontal, 5, 1);
    const down = normalAt(horizontal, 5, -1);
    expect(up[0]).toBeCloseTo(0);
    expect(up[1]).toBeCloseTo(-1);
    expect(down[1]).toBeCloseTo(1);
  });

  it("is perpendicular on a diagonal route", () => {
    const diag: XY[] = Array.from({ length: 10 }, (_, i) => [i, i]);
    const [nx, ny] = normalAt(diag, 5, 1);
    expect(nx + ny).toBeCloseTo(0); // dot with (1,1)/√2 is zero
    expect(ny).toBeLessThan(0);
  });

  it("falls back to straight up on a degenerate route", () => {
    expect(normalAt([[3, 3]], 0, 1)).toEqual([0, -1]);
  });
});

describe("layoutMarkers / layoutLabels", () => {
  const route: XY[] = Array.from({ length: 200 }, (_, i) => [100 + i * 4, 300]);
  const frame = { x: 0, y: 0, w: 1000, h: 600 };

  it("alternates marker numbers above and below the route", () => {
    const marks = layoutMarkers(
      route,
      [
        { index: 1, lat: 0, lon: 0, gain: 0 },
        { index: 2, lat: 0, lon: 0, gain: 0 },
      ],
      () => [400, 300],
      () => 14,
      10,
    );
    expect(marks[0]?.text[1]).toBeLessThan(300);
    expect(marks[1]?.text[1]).toBeGreaterThan(300);
  });

  it("places labels off the route and never on top of each other", () => {
    const anchors: { name: string; at: XY }[] = [
      { name: "Wellesley", at: [400, 300] },
      { name: "Newton", at: [420, 300] },
      { name: "Brookline", at: [440, 300] },
    ];
    const placed = layoutLabels(route, anchors, {
      fontSize: 20,
      charWidth: 0.5,
      offsets: [20, 40, 70],
      frame,
    });
    expect(placed.length).toBeGreaterThanOrEqual(2);
    for (const p of placed) {
      expect(p.box.y + p.box.h <= 300 || p.box.y >= 300).toBe(true);
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]?.box;
        const b = placed[j]?.box;
        if (!a || !b) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it("skips a label that cannot fit inside the frame", () => {
    const placed = layoutLabels(route, [{ name: "A very long place name", at: [400, 300] }], {
      fontSize: 20,
      charWidth: 0.5,
      offsets: [20],
      frame: { x: 380, y: 250, w: 60, h: 100 },
    });
    expect(placed).toEqual([]);
  });

  it("avoids taken boxes such as split markers", () => {
    const taken = [boxAround([400, 270], 30), boxAround([400, 330], 30)];
    const placed = layoutLabels(route, [{ name: "Natick", at: [400, 300] }], {
      fontSize: 20,
      charWidth: 0.5,
      offsets: [20, 60],
      frame,
      taken,
    });
    const box = placed[0]?.box;
    expect(box).toBeDefined();
    for (const t of taken) {
      if (!box) continue;
      const overlap =
        box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h;
      expect(overlap).toBe(false);
    }
  });
});

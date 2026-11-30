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

describe("marker collision pass", () => {
  const straightRoute: XY[] = Array.from({ length: 300 }, (_, i) => [100 + i * 3, 400]);
  const runs = [{ from: 0, to: 299, width: 15 }];
  const box = (b: { x: number; y: number; w: number; h: number }) => b;
  const overlap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const distToRoute = (b: ReturnType<typeof box>) =>
    Math.min(
      ...straightRoute.map(([x, y]) => {
        const dx = Math.max(b.x - x, 0, x - (b.x + b.w));
        const dy = Math.max(b.y - y, 0, y - (b.y + b.h));
        return Math.hypot(dx, dy);
      }),
    );

  it("keeps every label at least 4 units clear of the route stroke", () => {
    const markers = [1, 2, 3].map((index) => ({ index, lat: 0, lon: index, gain: 0 }));
    const marks = layoutMarkers(
      straightRoute,
      markers,
      (m) => [100 + m.lon * 200, 400],
      () => 20,
      {
        runs,
      },
    );
    for (const m of marks) expect(distToRoute(m.box)).toBeGreaterThanOrEqual(15 / 2 + 4 - 1e-9);
  });

  it("nudges a label that would overlap its neighbor", () => {
    // markers 2 and 3 sit 8 units apart: same side would overlap, so one gets nudged
    const pos = [200, 400, 408];
    const markers = pos.map((x, n) => ({ index: n + 1, lat: 0, lon: x, gain: 0 }));
    const marks = layoutMarkers(
      straightRoute,
      markers,
      (m) => [m.lon, 400],
      () => 20,
      { runs },
    );
    const visible = marks.filter((m) => !m.hidden);
    for (let i = 0; i < visible.length; i++)
      for (let j = i + 1; j < visible.length; j++)
        expect(
          overlap(
            visible[i]?.box ?? box({ x: 0, y: 0, w: 0, h: 0 }),
            visible[j]?.box ?? box({ x: -9, y: -9, w: 0, h: 0 }),
          ),
        ).toBe(false);
  });

  it("thins a dense cluster but keeps the first, last and largest-gain markers", () => {
    // 12 markers 4 units apart: far too tight for every label
    const markers = Array.from({ length: 12 }, (_, n) => ({
      index: n + 1,
      lat: 0,
      lon: 300 + n * 4,
      gain: n === 6 ? 50 : 1,
    }));
    const marks = layoutMarkers(
      straightRoute,
      markers,
      (m) => [m.lon, 400],
      () => 22,
      { runs },
    );
    const hidden = marks.filter((m) => m.hidden).map((m) => m.index);
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden).not.toContain(1);
    expect(hidden).not.toContain(12);
    expect(hidden).not.toContain(7); // largest gain
  });
});

describe("marker label spacing", () => {
  it("keeps at least 4 units between visible labels", () => {
    const route: XY[] = Array.from({ length: 400 }, (_, i) => [50 + i * 2, 300]);
    const markers = Array.from({ length: 8 }, (_, n) => ({
      index: n + 18,
      lat: 0,
      lon: 200 + n * 28,
      gain: 5,
    }));
    const marks = layoutMarkers(
      route,
      markers,
      (m) => [m.lon, 300],
      () => 24,
      {
        runs: [{ from: 0, to: 399, width: 11 }],
      },
    ).filter((m) => !m.hidden);
    for (let i = 0; i < marks.length; i++)
      for (let j = i + 1; j < marks.length; j++) {
        const a = marks[i]?.box;
        const b = marks[j]?.box;
        if (!a || !b) continue;
        const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
        expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(4);
      }
  });
});

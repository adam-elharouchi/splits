import { describe, expect, it } from "vitest";
import { nearestIndex, normalAt } from "../../src/lib/geo/labels";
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

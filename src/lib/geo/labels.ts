import type { XY } from "./project";

/** Index of the point in `xy` closest to `p`. Returns -1 for an empty route. */
export function nearestIndex(xy: readonly XY[], p: XY): number {
  let best = -1;
  let bestD = Infinity;
  xy.forEach((q, i) => {
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * Unit normal to the route at index i, measured across ±span points.
 * side = 1 points "up" (negative y); side = -1 points down. Falls back to straight up.
 */
export function normalAt(xy: readonly XY[], i: number, side: 1 | -1, span = 4): XY {
  const a = xy[Math.max(0, i - span)];
  const b = xy[Math.min(xy.length - 1, i + span)];
  if (!a || !b) return [0, -side];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len === 0) return [0, -side];
  let nx = -dy / len;
  let ny = dx / len;
  if ((side === 1 && ny > 0) || (side === -1 && ny < 0)) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

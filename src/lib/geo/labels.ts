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

export type Box = { x: number; y: number; w: number; h: number };

export type PlacedLabel = { name: string; x: number; y: number; box: Box };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const contains = (b: Box, p: XY): boolean =>
  p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h;

export type LabelLayout = {
  fontSize: number;
  /** Average glyph width as a fraction of font size. */
  charWidth: number;
  /** Distances from the route to try, nearest first. */
  offsets: number[];
  /** Labels must stay inside this box. */
  frame: Box;
  /** Boxes already taken (split markers, other furniture). */
  taken?: Box[];
};

/**
 * Place route labels beside the line (text-anchor middle, centered baseline),
 * trying both sides at increasing offsets, skipping any label that would cross
 * the route, another label, a taken box or the frame edge.
 */
export function layoutLabels(
  xy: readonly XY[],
  anchors: readonly { name: string; at: XY }[],
  { fontSize, charWidth, offsets, frame, taken = [] }: LabelLayout,
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const blocked = [...taken];
  const routeSample = xy.filter((_, i) => i % 3 === 0);
  anchors.forEach(({ name, at }, n) => {
    const i = nearestIndex(xy, at);
    if (i < 0) return;
    const w = name.length * fontSize * charWidth;
    const h = fontSize;
    const sides: (1 | -1)[] = n % 2 === 0 ? [-1, 1] : [1, -1];
    for (const off of offsets) {
      for (const side of sides) {
        const [nx, ny] = normalAt(xy, i, side, 8);
        const cx = at[0] + nx * (off + w * Math.abs(nx) * 0.5);
        const cy = at[1] + ny * (off + h * 0.5);
        const box = { x: cx - w / 2, y: cy - h / 2, w, h };
        const inside =
          box.x >= frame.x &&
          box.y >= frame.y &&
          box.x + box.w <= frame.x + frame.w &&
          box.y + box.h <= frame.y + frame.h;
        if (!inside) continue;
        if (blocked.some((b) => overlaps(b, box))) continue;
        if (routeSample.some((p) => contains(box, p))) continue;
        placed.push({ name, x: cx, y: cy, box });
        blocked.push(box);
        return;
      }
    }
  });
  return placed;
}

/** A square box around a point, for marking split markers as taken. */
export function boxAround([x, y]: XY, r: number): Box {
  return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
}

export type MarkerMark = { index: number; dot: XY; text: XY; size: number; box: Box };

/**
 * Split-marker positions: the dot on the route, its number offset along the
 * route normal (alternating sides so neighbors don't collide), and the box the
 * number occupies, so place labels can avoid it.
 */
export function layoutMarkers(
  xy: readonly XY[],
  markers: readonly { index: number; lat: number; lon: number; gain: number }[],
  project: (p: { lat: number; lon: number }) => XY,
  sizeOf: (gain: number) => number,
  baseOffset: number,
): MarkerMark[] {
  return markers.map((m, n) => {
    const dot = project(m);
    const size = sizeOf(m.gain);
    const [nx, ny] = normalAt(xy, nearestIndex(xy, dot), n % 2 === 0 ? 1 : -1);
    const off = baseOffset + size * 0.45;
    const text: XY = [dot[0] + nx * off, dot[1] + ny * off];
    const w = String(m.index).length * size * 0.62;
    return {
      index: m.index,
      dot,
      text,
      size,
      box: { x: text[0] - w / 2 - 2, y: text[1] - size / 2 - 2, w: w + 4, h: size + 4 },
    };
  });
}

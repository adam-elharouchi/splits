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

export type MarkerMark = {
  index: number;
  dot: XY;
  text: XY;
  size: number;
  box: Box;
  gain: number;
  /** True when the collision pass hid this number (the dot still draws). */
  hidden: boolean;
};

export type MarkerLayoutOptions = {
  /** Stroke runs of the route, so labels keep clear of the actual line weight. */
  runs?: readonly { from: number; to: number; width: number }[];
  /** Minimum gap between a label box and the route stroke, viewBox units. */
  clearance?: number;
};

const distToBox = (p: XY, b: Box): number => {
  const dx = Math.max(b.x - p[0], 0, p[0] - (b.x + b.w));
  const dy = Math.max(b.y - p[1], 0, p[1] - (b.y + b.h));
  return Math.hypot(dx, dy);
};

const textBox = (text: XY, index: number, size: number): Box => {
  const w = String(index).length * size * 0.62;
  return { x: text[0] - w / 2 - 2, y: text[1] - size / 2 - 2, w: w + 4, h: size + 4 };
};

/**
 * Split-marker layout with a collision pass:
 * 1. Place each number off the route along its normal (alternating sides), far
 *    enough to clear the local stroke width plus `clearance`.
 * 2. If its box overlaps an earlier label or comes within `clearance` of the
 *    route stroke, nudge it: up to 3 more tries, alternating sides, stepping out.
 * 3. Labels that still collide form clusters with their neighbors; every other
 *    label in a cluster is hidden, but the first and last markers on the route
 *    and the largest-gain marker always stay.
 */
export function layoutMarkers(
  xy: readonly XY[],
  markers: readonly { index: number; lat: number; lon: number; gain: number }[],
  project: (p: { lat: number; lon: number }) => XY,
  sizeOf: (gain: number) => number,
  { runs = [], clearance = 4 }: MarkerLayoutOptions = {},
): MarkerMark[] {
  const half = new Array<number>(xy.length).fill(1.5);
  for (const r of runs)
    for (let i = r.from; i <= r.to && i < half.length; i++) half[i] = r.width / 2;
  const sample = xy.map((p, i) => ({ p, hw: half[i] ?? 1.5 })).filter((_, i) => i % 2 === 0);
  const hitsRoute = (b: Box) => sample.some(({ p, hw }) => distToBox(p, b) < hw + clearance);
  // labels keep `clearance` between each other, as they do from the route
  const overlaps = (a: Box, b: Box) =>
    a.x - clearance < b.x + b.w &&
    b.x - clearance < a.x + a.w &&
    a.y - clearance < b.y + b.h &&
    b.y - clearance < a.y + a.h;

  const placed: (MarkerMark & { failed: boolean })[] = [];
  markers.forEach((m, n) => {
    const dot = project(m);
    const size = sizeOf(m.gain);
    const i = nearestIndex(xy, dot);
    const firstSide: 1 | -1 = n % 2 === 0 ? 1 : -1;
    const base = (half[i] ?? 1.5) + clearance + size * 0.55 + 2;
    const step = size * 0.6;
    // initial spot, then 3 nudges alternating sides and stepping outward
    const tries: [1 | -1, number][] = [
      [firstSide, base],
      [firstSide === 1 ? -1 : 1, base],
      [firstSide, base + step],
      [firstSide === 1 ? -1 : 1, base + step],
    ];
    let chosen: { text: XY; box: Box } | null = null;
    let fallback: { text: XY; box: Box } | null = null;
    for (const [side, off] of tries) {
      const [nx, ny] = normalAt(xy, i, side);
      const text: XY = [dot[0] + nx * off, dot[1] + ny * off];
      const box = textBox(text, m.index, size);
      fallback ??= { text, box };
      const clash = placed.some((q) => !q.hidden && overlaps(q.box, box)) || hitsRoute(box);
      if (!clash) {
        chosen = { text, box };
        break;
      }
    }
    const pick = chosen ?? fallback ?? { text: dot, box: textBox(dot, m.index, size) };
    placed.push({
      index: m.index,
      dot,
      size,
      gain: m.gain,
      hidden: false,
      failed: !chosen,
      ...pick,
    });
  });

  // clusters: runs of consecutive markers where each failed or touches a failed neighbor
  const touches = (a: number, b: number) => {
    const A = placed[a];
    const B = placed[b];
    return !!A && !!B && overlaps(A.box, B.box);
  };
  const inCluster = placed.map(
    (m, k) =>
      m.failed ||
      (k > 0 && placed[k - 1]?.failed && touches(k, k - 1)) ||
      (placed[k + 1]?.failed && touches(k, k + 1)),
  );
  const maxGain = placed.reduce(
    (best, m, k) => (m.gain > (placed[best]?.gain ?? -1) ? k : best),
    0,
  );
  const protectedIdx = new Set([0, placed.length - 1, maxGain]);
  let k = 0;
  while (k < placed.length) {
    if (!inCluster[k]) {
      k++;
      continue;
    }
    let end = k;
    while (end + 1 < placed.length && inCluster[end + 1]) end++;
    if (end > k) {
      for (let j = k; j <= end; j++) {
        const m = placed[j];
        if (m && (j - k) % 2 === 1 && !protectedIdx.has(j)) m.hidden = true;
      }
    }
    k = end + 1;
  }
  return placed.map((m) => ({
    index: m.index,
    dot: m.dot,
    text: m.text,
    size: m.size,
    box: m.box,
    gain: m.gain,
    hidden: m.hidden,
  }));
}

import type { Rect, XY } from "./geo/project";
import type { TrackPoint } from "./types";

export type Profile = {
  /** Outline of the elevation curve, left to right. */
  line: XY[];
  /** Vertical hachure strokes from the baseline up to the curve. */
  hachures: [XY, XY][];
  min: number; // meters
  max: number; // meters
};

/**
 * Elevation profile of a route laid into `frame`: distance on x, elevation on y.
 * Returns null without elevation data.
 */
export function elevationProfile(
  points: readonly TrackPoint[],
  frame: Rect,
  hachureGap = 5,
): Profile | null {
  const withEle = points.filter((p): p is TrackPoint & { ele: number } => p.ele !== null);
  const first = withEle[0];
  const last = withEle[withEle.length - 1];
  if (!first || !last || last.dist <= first.dist) return null;

  let min = Infinity;
  let max = -Infinity;
  for (const p of withEle) {
    min = Math.min(min, p.ele);
    max = Math.max(max, p.ele);
  }
  const range = Math.max(max - min, 10); // flat runs still get a readable band
  const base = frame.y + frame.height;
  const y = (e: number) => base - ((e - min) / range) * frame.height;

  // one point per horizontal unit keeps the path small
  const line: XY[] = [];
  let j = 0;
  for (let px = 0; px <= frame.width; px += 1) {
    const d = first.dist + (px / frame.width) * (last.dist - first.dist);
    while (j < withEle.length - 1 && (withEle[j + 1]?.dist ?? 0) < d) j++;
    const a = withEle[j] ?? first;
    const b = withEle[j + 1] ?? a;
    const t = b.dist > a.dist ? (d - a.dist) / (b.dist - a.dist) : 0;
    line.push([frame.x + px, y(a.ele + (b.ele - a.ele) * Math.min(1, Math.max(0, t)))]);
  }

  const hachures: [XY, XY][] = [];
  for (let px = 0; px <= frame.width; px += hachureGap) {
    const top = line[Math.round(px)];
    if (top) hachures.push([[top[0], base], top]);
  }

  return { line, hachures, min, max };
}

import type { TrackPoint } from "../types";
import { indexAtDistance } from "./metrics";

export type Trimmed = {
  ok: true;
  points: TrackPoint[]; // dist rebased to 0 at the cut
  segmentStarts: number[];
  /** For each kept point, the index of the source point it came from (cuts map to a neighbor). */
  sourceIndex: number[];
};

export type TrimResult = Trimmed | { ok: false; reason: "too-short" };

function lerpPoint(a: TrackPoint, b: TrackPoint, m: number): TrackPoint {
  const span = b.dist - a.dist;
  const t = span > 0 ? (m - a.dist) / span : 0;
  const ele = a.ele !== null && b.ele !== null ? a.ele + (b.ele - a.ele) * t : (a.ele ?? b.ele);
  const time =
    a.time && b.time
      ? new Date(a.time.getTime() + (b.time.getTime() - a.time.getTime()) * t)
      : null;
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, ele, time, dist: m };
}

/**
 * Privacy trim: cut `startM` from the start and `endM` from the end of the route,
 * interpolating exact cut points, so no original coordinate within those
 * distances survives. Distances are rebased so the new start is 0.
 */
export function trimByDistance(
  points: readonly TrackPoint[],
  segmentStarts: readonly number[],
  startM: number,
  endM: number,
): TrimResult {
  const total = points[points.length - 1]?.dist ?? 0;
  const from = Math.max(0, startM);
  const to = total - Math.max(0, endM);
  if (points.length < 2 || to - from < 1) return { ok: false, reason: "too-short" };

  const out: TrackPoint[] = [];
  const sourceIndex: number[] = [];

  const iStart = indexAtDistance(points, from); // first point with dist >= from
  const iEnd = indexAtDistance(points, to); // first point with dist >= to

  const first = points[iStart];
  const beforeFirst = points[iStart - 1];
  if (first && first.dist > from && beforeFirst) {
    out.push(lerpPoint(beforeFirst, first, from));
    sourceIndex.push(iStart);
  }
  for (let i = iStart; i < iEnd; i++) {
    const p = points[i];
    if (p && p.dist >= from && p.dist <= to) {
      out.push({ ...p });
      sourceIndex.push(i);
    }
  }
  const last = points[iEnd];
  const beforeLast = points[iEnd - 1];
  if (last) {
    if (last.dist === to || !beforeLast) out.push({ ...last });
    else out.push(lerpPoint(beforeLast, last, to));
    sourceIndex.push(last.dist === to ? iEnd : Math.max(0, iEnd - 1));
  }

  for (const p of out) p.dist -= from;

  const starts = new Set<number>([0]);
  for (const s of segmentStarts) {
    const k = sourceIndex.findIndex(
      (src, j) => src >= s && j > 0 && (sourceIndex[j - 1] ?? -1) < s,
    );
    if (k > 0) starts.add(k);
  }

  return {
    ok: true,
    points: out,
    segmentStarts: [...starts].sort((a, b) => a - b),
    sourceIndex,
  };
}

import { line } from "d3-shape";
import type { XY } from "./project";

export type WidthRange = { min: number; max: number };

export type StrokeRun = {
  d: string; // SVG path data
  width: number;
  bucket: number;
  from: number; // index into the input points (inclusive)
  to: number; // index into the input points (inclusive, shared with next run's `from`)
};

export type StrokeOptions = {
  buckets?: number; // number of distinct widths
  minRun?: number; // runs shorter than this (in kept points) merge into a neighbor
  /** Rolling-median window (kept points, odd) over the bucket sequence, so a width
   *  step holds for a stretch instead of flickering into beads. 1 disables. */
  smooth?: number;
  minGap?: number; // drop points closer than this (viewBox units) to the last kept one
};

const pathOf = line<XY>().digits(1);

const isSteps = (v: WidthRange | readonly number[]): v is readonly number[] => Array.isArray(v);

export function bucketOf(t: number, buckets: number): number {
  const clamped = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0.5;
  return Math.round(clamped * (buckets - 1));
}

export function widthFor(bucket: number, range: WidthRange, buckets: number): number {
  if (buckets <= 1) return (range.min + range.max) / 2;
  return range.min + ((range.max - range.min) * bucket) / (buckets - 1);
}

/** Indices of points kept after dropping ones within `minGap` of the last kept point. */
export function thinIndices(xy: readonly XY[], minGap: number): number[] {
  if (xy.length === 0) return [];
  const kept = [0];
  let last: XY = xy[0] ?? [0, 0];
  for (let i = 1; i < xy.length - 1; i++) {
    const p = xy[i];
    if (!p) continue;
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= minGap) {
      kept.push(i);
      last = p;
    }
  }
  if (xy.length > 1) kept.push(xy.length - 1);
  return kept;
}

/** Rolling median of small integers over an odd window (shrinks at the ends). */
export function medianFilter(xs: readonly number[], window: number): number[] {
  const half = Math.max(0, Math.floor(window / 2));
  if (half === 0) return [...xs];
  return xs.map((_, i) => {
    const win = xs.slice(Math.max(0, i - half), Math.min(xs.length, i + half + 1));
    const sorted = [...win].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  });
}

type Run = { start: number; end: number; bucket: number }; // positions in the kept list

function runsOf(buckets: readonly number[]): Run[] {
  const runs: Run[] = [];
  buckets.forEach((b, i) => {
    const last = runs[runs.length - 1];
    if (last && last.bucket === b) last.end = i;
    else runs.push({ start: i, end: i, bucket: b });
  });
  return runs;
}

/** Absorb runs shorter than minRun into the previous run (or the next, for the first). */
function absorbShortRuns(runs: Run[], minRun: number): Run[] {
  if (runs.length <= 1) return runs;
  const out: Run[] = [];
  runs.forEach((r, i) => {
    const short = r.end - r.start + 1 < minRun;
    const prev = out[out.length - 1];
    const next = runs[i + 1];
    if (short && prev) prev.end = r.end;
    else if (short && next) next.start = r.start;
    else if (prev && prev.bucket === r.bucket) prev.end = r.end;
    else out.push({ ...r });
  });
  return out;
}

/**
 * Split a projected route into runs of constant stroke width.
 * `paceNorm` is 0–1 per point (1 = slowest = heaviest); null draws one uniform mid-width run.
 */
export function strokeRuns(
  xy: readonly XY[],
  paceNorm: readonly number[] | null,
  widthsOrRange: WidthRange | readonly number[],
  { buckets: bucketOpt = 8, minRun = 3, minGap = 1.5, smooth = 15 }: StrokeOptions = {},
): StrokeRun[] {
  // Stepped widths (one per pace bucket) or a continuous min–max range.
  const steps = isSteps(widthsOrRange) ? widthsOrRange : null;
  const range: WidthRange = isSteps(widthsOrRange)
    ? { min: widthsOrRange[0] ?? 1, max: widthsOrRange[widthsOrRange.length - 1] ?? 1 }
    : widthsOrRange;
  const buckets = steps ? steps.length : bucketOpt;
  const widthOf = (b: number) => (steps ? (steps[b] ?? range.min) : widthFor(b, range, buckets));
  const kept = thinIndices(xy, minGap);
  if (kept.length < 2) return [];
  const origin: XY = [0, 0];
  const pts: XY[] = kept.map((i) => xy[i] ?? origin);

  if (!paceNorm) {
    const mid = Math.floor((buckets - 1) / 2);
    return [
      {
        d: pathOf(pts) ?? "",
        width: steps ? (steps[mid] ?? range.min) : (range.min + range.max) / 2,
        bucket: mid,
        from: 0,
        to: xy.length - 1,
      },
    ];
  }

  const rawBuckets = kept.map((i) => bucketOf(paceNorm[i] ?? 0.5, buckets));
  const bucketSeq = medianFilter(rawBuckets, smooth);
  const runs = absorbShortRuns(runsOf(bucketSeq), minRun);

  return runs.map((r, n) => {
    // Share the boundary point with the next run so round caps hide the join.
    const endPos = n < runs.length - 1 ? r.end + 1 : r.end;
    const slice = pts.slice(r.start, endPos + 1);
    return {
      d: pathOf(slice) ?? "",
      width: widthOf(r.bucket),
      bucket: r.bucket,
      from: kept[r.start] ?? 0,
      to: kept[endPos] ?? xy.length - 1,
    };
  });
}

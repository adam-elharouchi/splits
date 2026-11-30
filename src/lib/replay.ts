import type { Marker, RunStats, TrackPoint, Units } from "./types";
import { METERS_PER_UNIT } from "./types";

/**
 * Replay timeline for the trimmed route: the race clock (seconds since the run
 * started, so the trimmed opening still counts) at every point, or distance
 * standing in for time when the file has no timestamps.
 */
export type Timeline = { t: number[]; start: number; end: number; hasTime: boolean };

export function replayTimeline(points: readonly TrackPoint[], stats: RunStats): Timeline {
  const origin = stats.date?.getTime() ?? null;
  const hasTime = origin !== null && points.every((p) => p.time !== null);
  const t = points.map((p) =>
    hasTime && p.time && origin !== null ? (p.time.getTime() - origin) / 1000 : p.dist,
  );
  return { t, start: t[0] ?? 0, end: t[t.length - 1] ?? 0, hasTime };
}

/** Last point index at or before clock value s (binary search). */
export function indexAt({ t }: Timeline, s: number): number {
  if (t.length === 0) return -1;
  let lo = 0;
  let hi = t.length - 1;
  if (s <= (t[0] ?? 0)) return 0;
  if (s >= (t[hi] ?? 0)) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((t[mid] ?? 0) <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Clock value for progress p in [0, 1]. */
export function clockAt(tl: Timeline, p: number): number {
  return tl.start + (tl.end - tl.start) * Math.min(1, Math.max(0, p));
}

/** Pace (seconds per unit) over the last `windowSec` before point i; null without time or movement. */
export function paceAt(
  points: readonly TrackPoint[],
  tl: Timeline,
  i: number,
  units: Units,
  windowSec = 60,
): number | null {
  if (!tl.hasTime || i <= 0) return null;
  const now = tl.t[i] ?? 0;
  const j = indexAt(tl, now - windowSec);
  const dd = (points[i]?.dist ?? 0) - (points[j]?.dist ?? 0);
  const dt = now - (tl.t[j] ?? 0);
  if (dd < 5 || dt <= 0) return null;
  return (dt / dd) * METERS_PER_UNIT[units];
}

/** Split markers the runner has passed by trimmed distance d. */
export function markersPassed(
  markers: readonly Marker[],
  offsetM: number,
  d: number,
  units: Units,
): Marker[] {
  const unit = METERS_PER_UNIT[units];
  return markers.filter((m) => m.index * unit <= offsetM + d);
}

/** Index of the place label nearest behind the runner (labels are in route order). */
export function currentPlace(labelPoints: readonly number[], i: number): number {
  let found = -1;
  labelPoints.forEach((idx, n) => {
    if (idx <= i) found = n;
  });
  return found;
}

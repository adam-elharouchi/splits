import { METERS_PER_UNIT, type LatLon, type Split, type TrackPoint, type Units } from "../types";

const EARTH_RADIUS_M = 6_371_008.8; // IUGG mean radius

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Great-circle distance in meters. */
export function haversine(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Positive elevation gain between indices i0 and i1 (inclusive), ignoring
 * changes smaller than `minStep` meters. Uses a reference elevation that only
 * moves once the change exceeds the threshold, so GPS jitter never accumulates.
 */
export function gainBetween(
  eles: readonly (number | null)[],
  i0: number,
  i1: number,
  minStep = 1,
): number {
  let ref: number | null = null;
  let gain = 0;
  for (let i = Math.max(0, i0); i <= Math.min(eles.length - 1, i1); i++) {
    const e = eles[i];
    if (e === null || e === undefined) continue;
    if (ref === null) {
      ref = e;
      continue;
    }
    const delta = e - ref;
    if (Math.abs(delta) >= minStep) {
      if (delta > 0) gain += delta;
      ref = e;
    }
  }
  return gain;
}

/** Index of the first point whose dist >= m (binary search). Clamps to the last index. */
export function indexAtDistance(points: readonly { dist: number }[], m: number): number {
  let lo = 0;
  let hi = points.length - 1;
  if (hi < 0) return -1;
  if (m >= (points[hi]?.dist ?? 0)) return hi;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid]?.dist ?? 0) < m) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Linear interpolation of any per-point series at cumulative distance m. */
export function valueAtDistance(
  points: readonly { dist: number }[],
  values: readonly number[],
  m: number,
): number {
  const j = indexAtDistance(points, m);
  if (j <= 0) return values[0] ?? 0;
  const d0 = points[j - 1]?.dist ?? 0;
  const d1 = points[j]?.dist ?? d0;
  const v0 = values[j - 1] ?? 0;
  const v1 = values[j] ?? v0;
  return d1 > d0 ? v0 + ((v1 - v0) * (m - d0)) / (d1 - d0) : v1;
}

/** Interpolated position at cumulative distance m. */
export function pointAtDistance(points: readonly TrackPoint[], m: number): LatLon {
  const j = indexAtDistance(points, m);
  const b = points[Math.max(0, j)];
  const a = points[Math.max(0, j - 1)];
  if (!a || !b || b.dist <= a.dist) return { lat: b?.lat ?? 0, lon: b?.lon ?? 0 };
  const t = Math.min(1, Math.max(0, (m - a.dist) / (b.dist - a.dist)));
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
}

/** Segment number for each point. */
export function segmentIds(n: number, segmentStarts: readonly number[]): number[] {
  const ids = new Array<number>(n).fill(0);
  let seg = -1;
  let next = 0;
  for (let i = 0; i < n; i++) {
    while (next < segmentStarts.length && segmentStarts[next] === i) {
      seg++;
      next++;
    }
    ids[i] = Math.max(0, seg);
  }
  return ids;
}

/**
 * Cumulative moving seconds per point. Time across a segment boundary (a pause)
 * never counts, and neither do negative or missing time deltas. Null without timestamps.
 */
export function movingClock(
  points: readonly TrackPoint[],
  segmentStarts: readonly number[],
): number[] | null {
  if (!points.some((p) => p.time !== null)) return null;
  const starts = new Set(segmentStarts);
  const clock = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]?.time;
    const b = points[i]?.time;
    const dt = !starts.has(i) && a && b ? (b.getTime() - a.getTime()) / 1000 : 0;
    clock.push((clock[i - 1] ?? 0) + (dt > 0 ? dt : 0));
  }
  return clock;
}

/**
 * Pace (seconds per meter) at each point over a centered time window that never
 * crosses a segment boundary. A window with no movement returns Infinity, which
 * the percentile clamp later pins to the slowest displayed pace.
 */
export function paceSeries(
  points: readonly TrackPoint[],
  segmentStarts: readonly number[],
  clock: readonly number[],
  windowSec = 30,
): number[] {
  const n = points.length;
  const seg = segmentIds(n, segmentStarts);
  const half = windowSec / 2;
  const out = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    const t = clock[i] ?? 0;
    const s = seg[i];
    if (lo > i) lo = i;
    while (lo < i && (seg[lo] !== s || (clock[lo] ?? 0) < t - half)) lo++;
    if (hi < i) hi = i;
    while (hi + 1 < n && seg[hi + 1] === s && (clock[hi + 1] ?? 0) <= t + half) hi++;
    const dd = (points[hi]?.dist ?? 0) - (points[lo]?.dist ?? 0);
    const dt = (clock[hi] ?? 0) - (clock[lo] ?? 0);
    if (dd > 0.5 && dt > 0) out[i] = dt / dd;
  }
  return out;
}

/**
 * Splits of one unit each (the last may be partial). Seconds come from the moving
 * clock (null without time); gain comes from the (already smoothed) elevations.
 */
export function computeSplits(
  points: readonly TrackPoint[],
  clock: readonly number[] | null,
  eles: readonly (number | null)[],
  units: Units,
): Split[] {
  const total = points[points.length - 1]?.dist ?? 0;
  const unit = METERS_PER_UNIT[units];
  const splits: Split[] = [];
  for (let k = 1; (k - 1) * unit < total - 0.5; k++) {
    const from = (k - 1) * unit;
    const to = Math.min(k * unit, total);
    const seconds = clock
      ? valueAtDistance(points, clock, to) - valueAtDistance(points, clock, from)
      : null;
    const i0 = Math.max(0, indexAtDistance(points, from) - 1);
    const i1 = indexAtDistance(points, to);
    splits.push({
      index: k,
      distance: to - from,
      seconds,
      paceSecPerUnit: seconds === null ? null : (seconds / (to - from)) * unit,
      gain: gainBetween(eles, i0, i1),
    });
  }
  return splits;
}

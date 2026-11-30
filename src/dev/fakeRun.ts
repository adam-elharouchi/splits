/**
 * SESSION 2 ONLY — synthetic stand-in for the Boston fixture so the Bib poster
 * can be designed before GPX parsing exists. Delete in session 3.
 *
 * The route loosely follows Hopkinton → Boston via approximate waypoints; the
 * elevation and pace curves are invented to exercise the design mappings
 * (downhill start, Newton Hills, a slow water stop, a late fade).
 */
import { gainBetween, haversine } from "../lib/gpx/metrics";
import { clampToPercentiles, normalize } from "../lib/gpx/smooth";
import {
  METERS_PER_UNIT,
  type Marker,
  type Split,
  type TrackPoint,
  type Units,
} from "../lib/types";
import type { PosterProps } from "../posters/types";

const WAYPOINTS: [number, number][] = [
  [42.2296, -71.5196], // Hopkinton
  [42.2464, -71.4925],
  [42.2614, -71.4639], // Ashland
  [42.2766, -71.4243],
  [42.2795, -71.4165], // Framingham
  [42.2826, -71.3756],
  [42.2835, -71.3497], // Natick
  [42.2934, -71.3083],
  [42.2965, -71.2929], // Wellesley
  [42.3104, -71.2671],
  [42.3253, -71.2493], // Newton Lower Falls
  [42.3332, -71.2385], // firehouse turn
  [42.3392, -71.2114],
  [42.3376, -71.1867],
  [42.3378, -71.1702], // Heartbreak Hill
  [42.3383, -71.1502], // Cleveland Circle
  [42.3436, -71.1205],
  [42.3488, -71.0954], // Kenmore
  [42.3499, -71.0817], // Boylston St finish
];

// km along course → meters elevation (invented, Boston-shaped).
const PROFILE: [number, number][] = [
  [0, 150],
  [2, 120],
  [5, 95],
  [8, 75],
  [12, 70],
  [16, 55],
  [20, 45],
  [24, 40],
  [25.7, 15],
  [27, 35],
  [28.5, 30],
  [29.5, 45],
  [30.6, 38],
  [32.4, 50],
  [33.4, 72],
  [35, 55],
  [37, 35],
  [40, 10],
  [42.2, 5],
];

const TARGET_SECONDS = 3 * 3600 + 41 * 60 + 7; // 3:41:07
const START = Date.UTC(2026, 3, 20, 14, 2, 0);
const TRIM_M = 480;

function lerpProfile(km: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1];
    const b = PROFILE[i];
    if (a && b && km <= b[0]) return a[1] + ((b[1] - a[1]) * (km - a[0])) / (b[0] - a[0]);
  }
  return PROFILE[PROFILE.length - 1]?.[1] ?? 0;
}

/** Deterministic pseudo-random in [-1, 1]. */
const wiggle = (i: number, k: number): number => Math.sin(i * 12.9898 + k * 78.233) % 1;

function buildCourse(): { lat: number; lon: number }[] {
  const out: { lat: number; lon: number }[] = [];
  for (let w = 1; w < WAYPOINTS.length; w++) {
    const a = WAYPOINTS[w - 1];
    const b = WAYPOINTS[w];
    if (!a || !b) continue;
    const len = haversine({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });
    const steps = Math.max(2, Math.round(len / 25));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      // gentle curvature so legs aren't ruler-straight
      const bow = Math.sin(t * Math.PI) * 0.0012 * wiggle(w, 3);
      out.push({ lat: a[0] + (b[0] - a[0]) * t + bow, lon: a[1] + (b[1] - a[1]) * t - bow });
    }
  }
  const last = WAYPOINTS[WAYPOINTS.length - 1];
  if (last) out.push({ lat: last[0], lon: last[1] });
  return out;
}

export function fakeRun(units: Units = "mi"): PosterProps {
  const course = buildCourse();

  // cumulative distance
  const dist: number[] = [0];
  for (let i = 1; i < course.length; i++) {
    const a = course[i - 1];
    const b = course[i];
    dist.push((dist[i - 1] ?? 0) + (a && b ? haversine(a, b) : 0));
  }
  // waypoints are approximate; stretch to the official marathon distance
  const stretch = 42_195 / (dist[dist.length - 1] ?? 42_195);
  for (let i = 0; i < dist.length; i++) dist[i] = (dist[i] ?? 0) * stretch;
  const total = 42_195;
  const eles = dist.map((d) => lerpProfile((d / total) * 42.2) + wiggle(Math.round(d), 7) * 0.4);

  // raw pace (s/m) per point: grade, late fade, a water stop at ~20 mi
  const pace = dist.map((d, i) => {
    const prev = Math.max(0, i - 4);
    const run = d - (dist[prev] ?? 0);
    const grade = run > 0 ? ((eles[i] ?? 0) - (eles[prev] ?? 0)) / run : 0;
    const fade = 1 + 0.08 * (d / total) ** 2;
    const stop = Math.abs(d - 32_200) < 120 ? 2.2 : 1;
    return Math.max(0.2, 1 + 9 * grade) * fade * stop;
  });

  // integrate time, scale to the target finish
  const rawT: number[] = [0];
  for (let i = 1; i < dist.length; i++) {
    rawT.push((rawT[i - 1] ?? 0) + (pace[i] ?? 1) * ((dist[i] ?? 0) - (dist[i - 1] ?? 0)));
  }
  const scale = TARGET_SECONDS / (rawT[rawT.length - 1] ?? 1);
  const times = rawT.map((t) => t * scale);

  const all: TrackPoint[] = course.map((p, i) => ({
    lat: p.lat,
    lon: p.lon,
    ele: eles[i] ?? null,
    time: new Date(START + (times[i] ?? 0) * 1000),
    dist: dist[i] ?? 0,
  }));

  // splits on the full run
  const unit = METERS_PER_UNIT[units];
  const timeAt = (m: number): number => {
    const j = dist.findIndex((d) => d >= m);
    if (j <= 0) return j === 0 ? 0 : (times[times.length - 1] ?? 0);
    const d0 = dist[j - 1] ?? 0;
    const d1 = dist[j] ?? d0;
    const t0 = times[j - 1] ?? 0;
    const t1 = times[j] ?? t0;
    return t0 + ((t1 - t0) * (m - d0)) / (d1 - d0 || 1);
  };
  const idxAt = (m: number): number => {
    const j = dist.findIndex((d) => d >= m);
    return j < 0 ? dist.length - 1 : j;
  };

  const splits: Split[] = [];
  const markers: Marker[] = [];
  for (let k = 1; (k - 1) * unit < total; k++) {
    const from = (k - 1) * unit;
    const to = Math.min(k * unit, total);
    const seconds = timeAt(to) - timeAt(from);
    const gain = gainBetween(eles, idxAt(from), idxAt(to));
    splits.push({
      index: k,
      distance: to - from,
      seconds,
      paceSecPerUnit: (seconds / (to - from)) * unit,
      gain,
    });
    if (to === k * unit && to > TRIM_M && to < total - TRIM_M) {
      const p = all[idxAt(to)];
      if (p) markers.push({ index: k, lat: p.lat, lon: p.lon, gain });
    }
  }

  // privacy trim (geometry only), then pace normalization
  const keep = all
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.dist >= TRIM_M && p.dist <= total - TRIM_M);
  const points = keep.map(({ p }) => ({ ...p, dist: p.dist - TRIM_M }));
  const { values, lo, hi } = clampToPercentiles(keep.map(({ i }) => pace[i] ?? 1));

  return {
    points,
    paceNorm: normalize(values, lo, hi),
    splits,
    markers,
    stats: {
      distanceM: total,
      movingSec: TARGET_SECONDS,
      date: new Date(START),
      hasTime: true,
      hasEle: true,
    },
    units,
    title: "BOSTON MARATHON",
    labels: [],
  };
}

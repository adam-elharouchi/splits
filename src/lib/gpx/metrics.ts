import type { LatLon } from "../types";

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

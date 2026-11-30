import type { Units } from "./types";

/**
 * Elevation gain (m) per split that maps to full marker size. Absolute, not
 * relative to the run: flat courses stay near base size, Newton Hills peak.
 */
export const FULL_GAIN_M: Record<Units, number> = { mi: 40, km: 25 };

/** 0 (flat) to 1 (full climb) for one split's gain. */
export function markerT(gain: number, units: Units): number {
  if (!Number.isFinite(gain) || gain <= 0) return 0;
  return Math.min(1, gain / FULL_GAIN_M[units]);
}

/** Interpolate a size between base and max by markerT. */
export function markerSize(gain: number, units: Units, base: number, max: number): number {
  return base + (max - base) * markerT(gain, units);
}

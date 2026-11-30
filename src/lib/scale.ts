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

/**
 * Perceptual curve applied to normalized pace before it becomes stroke width.
 * A single long stop can own the top of the p5–p95 band and squeeze ordinary
 * running into the thinnest widths; a square-root curve spreads that range back
 * out while keeping 0 → 0, 1 → 1 and the order of every value.
 */
export const PACE_GAMMA = 0.5;

export function paceCurve(t: number): number {
  if (!Number.isFinite(t)) return 0.5;
  return Math.min(1, Math.max(0, t)) ** PACE_GAMMA;
}

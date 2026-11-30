import { haversine } from "./gpx/metrics";
import type { LatLon } from "./types";

export type Race = { name: string; finish: LatLon };

export const MARATHON_M = 42_195;

/** The World Marathon Majors. Finish coordinates are approximate (±a few hundred m). */
export const RACES: readonly Race[] = [
  { name: "Boston Marathon", finish: { lat: 42.3499, lon: -71.0784 } },
  { name: "New York City Marathon", finish: { lat: 40.7725, lon: -73.9768 } },
  { name: "Chicago Marathon", finish: { lat: 41.8738, lon: -87.6199 } },
  { name: "Berlin Marathon", finish: { lat: 52.5153, lon: 13.3731 } },
  { name: "London Marathon", finish: { lat: 51.503, lon: -0.1335 } },
  { name: "Tokyo Marathon", finish: { lat: 35.6813, lon: 139.7638 } },
  { name: "Sydney Marathon", finish: { lat: -33.8587, lon: 151.214 } },
];

export const MARATHON_RANGE_M = { min: 41_000, max: 43_500 };
export const FINISH_RADIUS_M = 1_500;

/**
 * Name of the race this run looks like, or null. Matches marathon distance and a
 * finish near a known finish line. Runs locally on the untrimmed finish point,
 * which never leaves the browser.
 */
export function detectRace(finish: LatLon | undefined, distanceM: number): string | null {
  if (!finish || distanceM < MARATHON_RANGE_M.min || distanceM > MARATHON_RANGE_M.max) return null;
  let best: { name: string; d: number } | null = null;
  for (const r of RACES) {
    const d = haversine(finish, r.finish);
    if (d <= FINISH_RADIUS_M && (!best || d < best.d)) best = { name: r.name, d };
  }
  return best?.name ?? null;
}

import { METERS_PER_UNIT, type RunStats, type Split, type Units } from "./types";

/** True for a trailing split shorter than one full unit. */
export function isPartial(split: Split, units: Units): boolean {
  return split.distance < METERS_PER_UNIT[units] - 1;
}

/** Index of the slowest complete, timed split; null when there is none. */
export function slowestSplit(splits: readonly Split[], units: Units): number | null {
  let worst: Split | null = null;
  for (const s of splits) {
    if (s.paceSecPerUnit === null || isPartial(s, units)) continue;
    if (!worst || s.paceSecPerUnit > (worst.paceSecPerUnit ?? 0)) worst = s;
  }
  return worst?.index ?? null;
}

/** Index of the fastest complete, timed split; null when there is none. */
export function fastestSplit(splits: readonly Split[], units: Units): number | null {
  let best: Split | null = null;
  for (const s of splits) {
    if (s.paceSecPerUnit === null || isPartial(s, units)) continue;
    if (!best || s.paceSecPerUnit < (best.paceSecPerUnit ?? Infinity)) best = s;
  }
  return best?.index ?? null;
}

/** The distance a poster headlines: the official race distance when known, else GPS. */
export function headlineDistance(stats: RunStats): number {
  return stats.officialM ?? stats.distanceM;
}

/** Average pace in seconds per unit, or null without time. */
export function averagePace(
  distanceM: number,
  seconds: number | null,
  units: Units,
): number | null {
  if (seconds === null || distanceM <= 0) return null;
  return seconds / (distanceM / METERS_PER_UNIT[units]);
}

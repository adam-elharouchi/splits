import type { ElementId } from "./design";
import { formatDistance, formatDuration } from "./format";
import { averagePace, fastestSplit, headlineDistance, slowestSplit } from "./splits";
import type { PosterProps } from "./types";

const FT_PER_M = 3.28084;

export type StatEntry = { id: ElementId; label: string; value: string };

/** Elevation in the unit system the runner picked: feet with miles, meters with km. */
export function formatElevation(meters: number, units: "mi" | "km"): string {
  const v = units === "mi" ? meters * FT_PER_M : meters;
  return `${Math.round(v).toLocaleString("en-US")} ${units === "mi" ? "FT" : "M"}`;
}

/**
 * Every stat the run supports, in poster order, filtered by what's switched on.
 * Stats the file can't provide (no time, no elevation) are left out.
 */
export function statEntries(
  { stats, splits, units }: Pick<PosterProps, "stats" | "splits" | "units">,
  show: Record<ElementId, boolean>,
): StatEntry[] {
  const U = units.toUpperCase();
  const headline = headlineDistance(stats);
  const pace = averagePace(headline, stats.movingSec, units);
  const fast = fastestSplit(splits, units);
  const slow = slowestSplit(splits, units);
  const splitValue = (index: number | null) => {
    const s = index === null ? undefined : splits[index - 1];
    return s?.seconds != null ? `${formatDuration(s.seconds)} · ${U} ${s.index}` : null;
  };

  const all: [ElementId, string, string | null][] = [
    ["distance", "Distance", `${formatDistance(headline, units)} ${U}`],
    ["elapsed", "Final time", stats.elapsedSec !== null ? formatDuration(stats.elapsedSec) : null],
    ["moving", "Moving time", stats.movingSec !== null ? formatDuration(stats.movingSec) : null],
    ["avgPace", "Avg pace", pace !== null ? `${formatDuration(pace)} /${U}` : null],
    ["gain", "Elevation gain", stats.hasEle ? formatElevation(stats.gainM, units) : null],
    [
      "maxEle",
      "Highest point",
      stats.maxEleM !== null ? formatElevation(stats.maxEleM, units) : null,
    ],
    ["fastest", `Fastest ${U}`, splitValue(fast)],
    ["slowest", `Slowest ${U}`, splitValue(slow)],
  ];
  return all
    .filter(([id, , value]) => show[id] && value !== null)
    .map(([id, label, value]) => ({ id, label, value: value ?? "" }));
}

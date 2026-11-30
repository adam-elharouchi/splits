import { computeSplits, movingClock, paceSeries, pointAtDistance } from "./gpx/metrics";
import { clampToPercentiles, quintileBuckets, rollingMedian } from "./gpx/smooth";
import { trimByDistance } from "./gpx/trim";
import { MARATHON_M, detectRace } from "./races";
import { defaultTitle } from "./title";
import {
  METERS_PER_UNIT,
  type Marker,
  type ParsedTrack,
  type PosterProps,
  type Units,
} from "./types";

export type BuildOptions = { units: Units; trimM: number };

export type BuildResult =
  | { ok: true; poster: Omit<PosterProps, "design">; race: string | null }
  | { ok: false; reason: "too-short" };

/**
 * Parsed track → everything a poster needs.
 * Stats, splits and marker positions come from the FULL run; geometry and pace
 * normalization come from the TRIMMED route. Labels are filled in later (async).
 */
export function buildPosterData(parsed: ParsedTrack, { units, trimM }: BuildOptions): BuildResult {
  const { points, segmentStarts } = parsed;
  const total = points[points.length - 1]?.dist ?? 0;

  const eles = parsed.hasEle
    ? rollingMedian(
        points.map((p) => p.ele),
        7,
      )
    : points.map(() => null);
  const clock = parsed.hasTime ? movingClock(points, segmentStarts) : null;
  const splits = computeSplits(points, clock, eles, units);
  const pace = clock ? paceSeries(points, segmentStarts, clock) : null;

  const trimmed = trimByDistance(points, segmentStarts, trimM, trimM);
  if (!trimmed.ok) return trimmed;

  let paceNorm: number[] | null = null;
  if (pace) {
    const shown = trimmed.sourceIndex.map((i) => pace[i] ?? Number.POSITIVE_INFINITY);
    const { values } = clampToPercentiles(shown);
    // 5 stepped widths by pace quintile, after the p5–p95 clamp (0 = fastest, 1 = slowest)
    paceNorm = quintileBuckets(values).map((b) => b / 4);
  }

  const unit = METERS_PER_UNIT[units];
  const markers: Marker[] = [];
  for (const s of splits) {
    const at = s.index * unit;
    if (at > total) break;
    if (at <= trimM || at >= total - trimM) continue;
    markers.push({ index: s.index, ...pointAtDistance(points, at), gain: s.gain });
  }

  const date = points.find((p) => p.time !== null)?.time ?? null;
  const lastTime = [...points].reverse().find((p) => p.time !== null)?.time ?? null;
  const eleValues = eles.filter((e): e is number => e !== null);
  const race = detectRace(points[points.length - 1], total);

  return {
    ok: true,
    race,
    poster: {
      points: trimmed.points,
      offsetM: Math.min(trimM, total),
      paceNorm,
      splits,
      markers,
      stats: {
        distanceM: total,
        officialM: race ? MARATHON_M : null,
        movingSec: clock ? (clock[clock.length - 1] ?? null) : null,
        elapsedSec: date && lastTime ? (lastTime.getTime() - date.getTime()) / 1000 : null,
        gainM: splits.reduce((sum, s) => sum + s.gain, 0),
        maxEleM: eleValues.length ? Math.max(...eleValues) : null,
        date,
        hasTime: parsed.hasTime,
        hasEle: parsed.hasEle,
      },
      units,
      title: defaultTitle({ race, gpxName: parsed.name, city: null, date }),
      labels: [],
      bib: null,
    },
  };
}

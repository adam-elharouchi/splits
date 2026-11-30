import type { Design } from "./design";

export type Units = "mi" | "km";

export type LatLon = { lat: number; lon: number };

export type TrackPoint = {
  lat: number;
  lon: number;
  ele: number | null; // meters
  time: Date | null;
  dist: number; // cumulative meters from first kept point
};

export type Split = {
  index: number; // 1-based mile or km
  distance: number; // meters (last split may be partial)
  seconds: number | null;
  paceSecPerUnit: number | null;
  gain: number; // meters of positive elevation change
};

export type Label = { lat: number; lon: number; name: string };

/** A split boundary on the route, sized later by its split's gain. */
export type Marker = { index: number; lat: number; lon: number; gain: number };

/** Headline numbers. Always computed from the full, untrimmed run. */
export type RunStats = {
  distanceM: number; // GPS distance of the full run
  /** Official race distance when the run matched a known race (42,195 m), else null. */
  officialM: number | null;
  movingSec: number | null;
  /** First to last timestamp, pauses included: the "final time". */
  elapsedSec: number | null;
  /** Total positive elevation change (smoothed, 1 m noise floor), meters. */
  gainM: number;
  /** Highest smoothed elevation, meters; null without elevation. */
  maxEleM: number | null;
  date: Date | null;
  hasTime: boolean;
  hasEle: boolean;
};

/** Output of parsing: points across all segments, with segment boundaries kept. */
export type ParsedTrack = {
  points: TrackPoint[];
  /** Index of the first point of each segment (always starts with 0). */
  segmentStarts: number[];
  name: string | null;
  hasTime: boolean;
  hasEle: boolean;
};

export const METERS_PER_UNIT: Record<Units, number> = { mi: 1609.344, km: 1000 };

/** Everything a poster renders. Defined here so lib never imports from posters/. */
export type PosterProps = {
  points: TrackPoint[]; // already trimmed and smoothed
  /** Full-run distance of points[0] (the start trim), so trimmed dist + offsetM = full-run dist. */
  offsetM: number;
  /** Pace per point, clamped to p5–p95 and normalized to 0–1 (1 = slowest). Null without timestamps. */
  paceNorm: number[] | null;
  splits: Split[]; // full run
  markers: Marker[]; // split boundaries that survive the trim
  stats: RunStats; // full run
  units: Units;
  title: string;
  labels: Label[];
  /** Race bib number entered by the runner (digits), or null. */
  bib: string | null;
  /** Palette, visible elements and block offsets chosen by the runner. */
  design: Design;
};

export type PosterStyleId = "bib" | "survey" | "swiss";

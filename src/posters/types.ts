import type { Label, Marker, RunStats, Split, TrackPoint, Units } from "../lib/types";

export type PosterProps = {
  points: TrackPoint[]; // already trimmed and smoothed
  /** Pace per point, clamped to p5–p95 and normalized to 0–1 (1 = slowest). Null without timestamps. */
  paceNorm: number[] | null;
  splits: Split[]; // full run
  markers: Marker[]; // split boundaries that survive the trim
  stats: RunStats; // full run
  units: Units;
  title: string;
  labels: Label[];
};

export type PosterStyleId = "bib" | "survey" | "swiss";

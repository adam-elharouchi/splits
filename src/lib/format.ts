import { METERS_PER_UNIT, type Units } from "./types";

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** 13267 → "3:41:07"; 506 → "8:26". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
}

/** 42195 m in miles → "26.2". */
export function formatDistance(meters: number, units: Units, digits = 1): string {
  return (meters / METERS_PER_UNIT[units]).toFixed(digits);
}

/** "26.2 MI · 3:41:07", or "26.2 MI" without time. */
export function formatSummary(meters: number, seconds: number | null, units: Units): string {
  const dist = `${formatDistance(meters, units)} ${units.toUpperCase()}`;
  return seconds === null ? dist : `${dist} · ${formatDuration(seconds)}`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Keep digits only, at most 6: what a bib number field accepts. */
export function sanitizeBib(input: string): string {
  return input.replace(/\D/g, "").slice(0, 6);
}

/** "APR 20, 2026" (UTC, so the poster never shifts a day by viewer timezone). */
export function formatDate(d: Date): string {
  return `${MONTHS[d.getUTCMonth()] ?? ""} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

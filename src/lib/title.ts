import { formatDate } from "./format";

/** Names devices and Strava give by default; they say nothing about the run. */
const GENERIC =
  /^\s*((early |late )?(morning|afternoon|evening|night|lunch)\s+)?(run|running|jog|activity)\s*$/i;

export function isGenericName(name: string): boolean {
  return GENERIC.test(name) || /^\s*\S+ running\s*$/i.test(name);
}

/**
 * Default poster title: the race name, else a meaningful GPX name, else
 * "<city> · <date>", else the date, else "Untitled run".
 */
export function defaultTitle({
  race,
  gpxName,
  city,
  date,
}: {
  race: string | null;
  gpxName: string | null;
  city: string | null;
  date: Date | null;
}): string {
  if (race) return race;
  if (gpxName && gpxName.trim() && !isGenericName(gpxName)) return gpxName.trim();
  const parts = [city, date ? formatDate(date) : null].filter((p): p is string => Boolean(p));
  return parts.length ? parts.join(" · ") : "Untitled run";
}

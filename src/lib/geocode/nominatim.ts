import { pointAtDistance } from "../gpx/metrics";
import type { Label, LatLon, TrackPoint } from "../types";

/**
 * Reverse geocoding against OpenStreetMap Nominatim, within its usage policy:
 * at most 1 request per second, at most 8 lookups per poster, results cached in
 * memory and (when available) localStorage. Only points from the TRIMMED route
 * are ever sent. Failures resolve to no label; they never throw to the caller
 * (except AbortError, which the caller asked for).
 */

export const ENDPOINT = "https://nominatim.openstreetmap.org/reverse";
export const MAX_LOOKUPS = 8;
export const MIN_INTERVAL_MS = 1000;
const STORAGE_PREFIX = "splits:geo:";

export type Place = { name: string | null; city: string | null };

type Address = {
  suburb?: string;
  neighbourhood?: string;
  town?: string;
  village?: string;
  city?: string;
};

export type GeocoderDeps = {
  fetch: (url: string, init: { signal?: AbortSignal }) => Promise<Response>;
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  now: () => number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
};

/** Cache key and request precision: 3 decimals (~110 m). */
export function cacheKey(p: LatLon): string {
  return `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
}

export function reverseUrl(p: LatLon): string {
  return `${ENDPOINT}?format=jsonv2&zoom=14&lat=${p.lat.toFixed(3)}&lon=${p.lon.toFixed(3)}`;
}

/** suburb → neighbourhood → town → city, per CLAUDE.md. */
export function pickName(a: Address | undefined): string | null {
  return a?.suburb ?? a?.neighbourhood ?? a?.town ?? a?.city ?? null;
}

/** n points spread evenly along the route, never at its ends. */
export function samplePoints(points: readonly TrackPoint[], n = MAX_LOOKUPS): LatLon[] {
  const total = points[points.length - 1]?.dist ?? 0;
  if (points.length < 2 || total <= 0) return [];
  const count = Math.min(n, MAX_LOOKUPS);
  return Array.from({ length: count }, (_, i) =>
    pointAtDistance(points, (total * (i + 0.5)) / count),
  );
}

/** Drop a label when it repeats the previous one. */
export function dedupeConsecutive(labels: readonly Label[]): Label[] {
  return labels.filter((l, i) => i === 0 || l.name !== labels[i - 1]?.name);
}

const ADDRESS_KEYS = ["suburb", "neighbourhood", "town", "village", "city"] as const;

/** Pull the string fields we use out of an untrusted Nominatim response. */
export function readAddress(body: unknown): Address | undefined {
  if (!body || typeof body !== "object" || !("address" in body)) return undefined;
  const raw = body.address;
  if (!raw || typeof raw !== "object") return undefined;
  const out: Address = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = ADDRESS_KEYS.find((known) => known === k);
    if (key && typeof v === "string" && v.trim()) out[key] = v.trim();
  }
  return out;
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

export function createGeocoder({ fetch, storage, now, sleep }: GeocoderDeps) {
  const memory = new Map<string, Place>();
  let lastRequestAt = -Infinity;
  let queue: Promise<unknown> = Promise.resolve();

  function readStored(key: string): Place | null {
    try {
      const raw = storage?.getItem(STORAGE_PREFIX + key);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && "name" in parsed && "city" in parsed) {
        const { name, city } = parsed;
        return {
          name: typeof name === "string" ? name : null,
          city: typeof city === "string" ? city : null,
        };
      }
    } catch {
      // storage unavailable (private mode, quota, disabled): memory cache only
    }
    return null;
  }

  function writeStored(key: string, place: Place): void {
    try {
      storage?.setItem(STORAGE_PREFIX + key, JSON.stringify(place));
    } catch {
      // ignore: caching is best-effort
    }
  }

  async function request(p: LatLon, signal?: AbortSignal): Promise<Place | null> {
    const wait = lastRequestAt + MIN_INTERVAL_MS - now();
    if (wait > 0) await sleep(wait, signal);
    signal?.throwIfAborted();
    lastRequestAt = now();
    try {
      const res = await fetch(reverseUrl(p), signal ? { signal } : {});
      if (!res.ok) return null;
      const body: unknown = await res.json();
      const address = readAddress(body);
      return { name: pickName(address), city: address?.city ?? address?.town ?? null };
    } catch (e) {
      if (isAbort(e)) throw e;
      return null;
    }
  }

  /** One lookup: cache first, then a rate-limited request. Requests run one at a time. */
  function reverse(p: LatLon, signal?: AbortSignal): Promise<Place | null> {
    const key = cacheKey(p);
    const hit = memory.get(key) ?? readStored(key);
    if (hit) {
      memory.set(key, hit);
      return Promise.resolve(hit);
    }
    const job = queue.then(async () => {
      const again = memory.get(key);
      if (again) return again;
      const place = await request(p, signal);
      if (place) {
        memory.set(key, place);
        writeStored(key, place);
      }
      return place;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  /** Labels for a (trimmed) route plus the finish-side city, for the title fallback. */
  async function labelsFor(
    points: readonly TrackPoint[],
    signal?: AbortSignal,
  ): Promise<{ labels: Label[]; city: string | null }> {
    const samples = samplePoints(points);
    const labels: Label[] = [];
    let city: string | null = null;
    for (const s of samples) {
      const place = await reverse(s, signal);
      if (place?.name) labels.push({ lat: s.lat, lon: s.lon, name: place.name });
      if (place?.city) city = place.city;
    }
    return { labels: dedupeConsecutive(labels), city };
  }

  return { reverse, labelsFor };
}

export type Geocoder = ReturnType<typeof createGeocoder>;

/** Sleep that rejects with AbortError when the signal fires. */
export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

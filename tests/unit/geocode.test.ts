// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  cacheKey,
  createGeocoder,
  dedupeConsecutive,
  MAX_LOOKUPS,
  pickName,
  readAddress,
  reverseUrl,
  samplePoints,
  type GeocoderDeps,
} from "../../src/lib/geocode/nominatim";
import { haversine } from "../../src/lib/gpx/metrics";
import { parseGpx } from "../../src/lib/gpx/parse";
import { buildPosterData } from "../../src/lib/pipeline";
import { cases } from "../helpers/makeGpx";

type Call = { url: string; at: number };

/** Fake clock + fetch: sleep advances time, fetch records when it was called. */
type HarnessOptions = {
  respond?: (url: string) => Response;
  storage?: GeocoderDeps["storage"];
};

const defaultRespond = (url: string): Response =>
  new Response(JSON.stringify({ address: { suburb: `S${new URL(url).searchParams.get("lat")}` } }));

function harness({ respond = defaultRespond, storage = null }: HarnessOptions = {}) {
  let t = 0;
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const deps: GeocoderDeps = {
    now: () => t,
    sleep: async (ms, signal) => {
      signal?.throwIfAborted();
      sleeps.push(ms);
      t += ms;
    },
    fetch: async (url, init) => {
      init.signal?.throwIfAborted();
      calls.push({ url, at: t });
      return respond(url);
    },
    storage,
  };
  return { geocoder: createGeocoder(deps), calls, sleeps };
}

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

const boston = { lat: 42.34987, lon: -71.07841 };

describe("request shape", () => {
  it("rounds coordinates to 3 decimals for both the cache key and the URL", () => {
    expect(cacheKey(boston)).toBe("42.350,-71.078");
    expect(reverseUrl(boston)).toBe(
      "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=42.350&lon=-71.078",
    );
  });

  it("picks suburb, then neighbourhood, then town, then city", () => {
    expect(pickName({ suburb: "Back Bay", city: "Boston" })).toBe("Back Bay");
    expect(pickName({ neighbourhood: "Kenmore", city: "Boston" })).toBe("Kenmore");
    expect(pickName({ town: "Natick", city: "Boston" })).toBe("Natick");
    expect(pickName({ city: "Boston" })).toBe("Boston");
    expect(pickName(undefined)).toBeNull();
  });

  it("reads only string address fields from untrusted JSON", () => {
    expect(readAddress({ address: { suburb: 5, town: " Wellesley ", evil: "x" } })).toEqual({
      town: "Wellesley",
    });
    expect(readAddress({ error: "Unable to geocode" })).toBeUndefined();
    expect(readAddress(null)).toBeUndefined();
  });

  it("drops consecutive duplicate names only", () => {
    const l = (name: string) => ({ lat: 0, lon: 0, name });
    expect(dedupeConsecutive([l("A"), l("A"), l("B"), l("A")]).map((x) => x.name)).toEqual([
      "A",
      "B",
      "A",
    ]);
  });
});

describe("samplePoints", () => {
  const t = parseGpx(cases.straight10mi());

  it("returns at most 8 points spread evenly, never at the ends", () => {
    const s = samplePoints(t.points, 20);
    expect(s).toHaveLength(MAX_LOOKUPS);
    const start = t.points[0];
    const end = t.points[t.points.length - 1];
    if (!start || !end) throw new Error("missing points");
    const total = end.dist;
    expect(haversine(start, s[0] ?? start)).toBeCloseTo(total / 16, -1);
    expect(haversine(end, s[7] ?? end)).toBeCloseTo(total / 16, -1);
  });
});

describe("geocoder", () => {
  it("spaces requests at least 1 second apart", async () => {
    const { geocoder, calls } = harness();
    await Promise.all([0, 1, 2].map((i) => geocoder.reverse({ lat: 42 + i * 0.01, lon: -71 })));
    expect(calls).toHaveLength(3);
    expect((calls[1]?.at ?? 0) - (calls[0]?.at ?? 0)).toBeGreaterThanOrEqual(1000);
    expect((calls[2]?.at ?? 0) - (calls[1]?.at ?? 0)).toBeGreaterThanOrEqual(1000);
  });

  it("serves repeats from the memory cache", async () => {
    const { geocoder, calls } = harness();
    await geocoder.reverse(boston);
    await geocoder.reverse({ lat: 42.3502, lon: -71.0782 }); // same 3-decimal key
    expect(calls).toHaveLength(1);
  });

  it("serves from localStorage across sessions", async () => {
    const storage = new MemoryStorage();
    await harness({ storage }).geocoder.reverse(boston);
    const second = harness({ storage });
    const place = await second.geocoder.reverse(boston);
    expect(second.calls).toHaveLength(0);
    expect(place?.name).toBe("S42.350");
  });

  it("keeps working when localStorage throws", async () => {
    const storage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    const { geocoder } = harness({ storage });
    expect((await geocoder.reverse(boston))?.name).toBe("S42.350");
  });

  it("resolves to no label on HTTP errors and network failures, without caching them", async () => {
    let fail = true;
    const { geocoder, calls } = harness({
      respond: () => {
        if (fail) throw new TypeError("Failed to fetch");
        return new Response(JSON.stringify({ address: { town: "Natick" } }));
      },
    });
    expect(await geocoder.reverse(boston)).toBeNull();
    fail = false;
    expect((await geocoder.reverse(boston))?.name).toBe("Natick");
    expect(calls).toHaveLength(2);

    const http = harness({ respond: () => new Response("busy", { status: 503 }) });
    expect(await http.geocoder.reverse(boston)).toBeNull();
  });

  it("returns labels for a route, deduped, with the finish-side city", async () => {
    const names = [
      "Hopkinton",
      "Hopkinton",
      "Natick",
      "Newton",
      "Newton",
      "Brookline",
      "Boston",
      "Boston",
    ];
    let n = 0;
    const { geocoder, calls } = harness({
      respond: () =>
        new Response(JSON.stringify({ address: { town: names[n++ % 8], city: "Boston" } })),
    });
    const t = parseGpx(cases.straight10mi());
    const { labels, city } = await geocoder.labelsFor(t.points);
    expect(calls).toHaveLength(8);
    expect(labels.map((l) => l.name)).toEqual([
      "Hopkinton",
      "Natick",
      "Newton",
      "Brookline",
      "Boston",
    ]);
    expect(city).toBe("Boston");
  });

  it("stops when aborted", async () => {
    const { geocoder } = harness();
    const controller = new AbortController();
    controller.abort();
    const t = parseGpx(cases.straight10mi());
    await expect(geocoder.labelsFor(t.points, controller.signal)).rejects.toThrow(/abort/i);
  });

  it("never sends a coordinate from the privacy trim zones", async () => {
    const parsed = parseGpx(cases.straight10mi());
    const r = buildPosterData(parsed, { units: "mi", trimM: 480 });
    if (!r.ok) throw new Error("expected ok");
    const { geocoder, calls } = harness();
    await geocoder.labelsFor(r.poster.points);
    const start = parsed.points[0];
    const end = parsed.points[parsed.points.length - 1];
    if (!start || !end) throw new Error("missing points");
    expect(calls.length).toBeGreaterThan(0);
    for (const { url } of calls) {
      const q = new URL(url).searchParams;
      const p = { lat: Number(q.get("lat")), lon: Number(q.get("lon")) };
      expect(haversine(start, p)).toBeGreaterThan(480);
      expect(haversine(end, p)).toBeGreaterThan(480);
    }
  });
});

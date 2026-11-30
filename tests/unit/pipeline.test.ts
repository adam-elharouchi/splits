// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { haversine } from "../../src/lib/gpx/metrics";
import { parseGpx } from "../../src/lib/gpx/parse";
import { buildPosterData } from "../../src/lib/pipeline";
import { detectRace } from "../../src/lib/races";
import { defaultTitle, isGenericName } from "../../src/lib/title";
import { cases } from "../helpers/makeGpx";

const opts = { units: "mi" as const, trimM: 480 };

describe("detectRace", () => {
  it("recognizes a marathon finishing on Boylston St", () => {
    expect(detectRace({ lat: 42.3497, lon: -71.0787 }, 42_400)).toBe("Boston Marathon");
  });

  it("ignores a half marathon with the same finish", () => {
    expect(detectRace({ lat: 42.3497, lon: -71.0787 }, 21_100)).toBeNull();
  });

  it("ignores a marathon-length run far from any known finish", () => {
    expect(detectRace({ lat: 44.98, lon: -93.26 }, 42_195)).toBeNull();
  });
});

describe("defaultTitle", () => {
  const date = new Date(Date.UTC(2026, 3, 20));

  it("prefers the race name", () => {
    expect(defaultTitle({ race: "Boston Marathon", gpxName: "x", city: "Boston", date })).toBe(
      "Boston Marathon",
    );
  });

  it("uses a meaningful GPX name but skips generic ones", () => {
    expect(isGenericName("Morning Run")).toBe(true);
    expect(isGenericName("Boston Running")).toBe(true);
    expect(defaultTitle({ race: null, gpxName: "Charles River loop", city: null, date })).toBe(
      "Charles River loop",
    );
    expect(defaultTitle({ race: null, gpxName: "Morning Run", city: "Boston", date })).toBe(
      "Boston · APR 20, 2026",
    );
  });

  it("falls back to the date, then to Untitled run", () => {
    expect(defaultTitle({ race: null, gpxName: null, city: null, date })).toBe("APR 20, 2026");
    expect(defaultTitle({ race: null, gpxName: null, city: null, date: null })).toBe(
      "Untitled run",
    );
  });
});

describe("buildPosterData", () => {
  it("titles a synthetic Boston finish as the Boston Marathon", () => {
    const r = buildPosterData(parseGpx(cases.bostonFinish()), opts);
    expect(r.ok && r.poster.title).toBe("Boston Marathon");
  });

  it("headlines the official 26.2 for a detected race but keeps the GPS distance", () => {
    const r = buildPosterData(parseGpx(cases.bostonFinish(42_600)), opts);
    if (!r.ok) throw new Error("expected ok");
    expect(r.poster.stats.officialM).toBe(42_195);
    expect(r.poster.stats.distanceM).toBeCloseTo(42_600, -1);
    expect(r.poster.bib).toBeNull();
  });

  it("does not title a half marathon on the same finish", () => {
    const r = buildPosterData(parseGpx(cases.bostonFinish(21_100)), opts);
    expect(r.ok && r.poster.title).not.toBe("Boston Marathon");
  });

  it("takes stats from the full run but geometry from the trimmed route", () => {
    const parsed = parseGpx(cases.straight10mi());
    const r = buildPosterData(parsed, opts);
    if (!r.ok) throw new Error("expected ok");
    const full = parsed.points[parsed.points.length - 1]?.dist ?? 0;
    expect(r.poster.stats.distanceM).toBeCloseTo(full, 6);
    expect(r.poster.stats.officialM).toBeNull();
    expect(r.poster.offsetM).toBe(480);
    expect(r.poster.stats.movingSec).toBeCloseTo(4800, 0);
    expect(r.poster.splits).toHaveLength(10);
    const shown = r.poster.points[r.poster.points.length - 1]?.dist ?? 0;
    expect(shown).toBeCloseTo(full - 960, 3);
  });

  it("keeps no coordinate from the trim zones (privacy)", () => {
    const parsed = parseGpx(cases.straight10mi());
    const r = buildPosterData(parsed, opts);
    if (!r.ok) throw new Error("expected ok");
    const start = parsed.points[0];
    const end = parsed.points[parsed.points.length - 1];
    if (!start || !end) throw new Error("missing points");
    const coords = [...r.poster.points, ...r.poster.markers];
    for (const p of coords) {
      expect(haversine(start, p)).toBeGreaterThanOrEqual(479.99);
      expect(haversine(end, p)).toBeGreaterThanOrEqual(479.99);
    }
  });

  it("drops markers inside the trim zones", () => {
    const r = buildPosterData(parseGpx(cases.straight10mi()), opts);
    if (!r.ok) throw new Error("expected ok");
    // mile 10 is exactly at the finish, inside the end trim
    expect(r.poster.markers.map((m) => m.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("renders without timestamps: no pace, no time", () => {
    const r = buildPosterData(parseGpx(cases.noTime()), opts);
    if (!r.ok) throw new Error("expected ok");
    expect(r.poster.paceNorm).toBeNull();
    expect(r.poster.stats.movingSec).toBeNull();
    expect(r.poster.splits.every((s) => s.seconds === null)).toBe(true);
  });

  it("renders without elevation: zero gain everywhere", () => {
    const r = buildPosterData(parseGpx(cases.noEle()), opts);
    if (!r.ok) throw new Error("expected ok");
    expect(r.poster.splits.every((s) => s.gain === 0)).toBe(true);
  });

  it("emits only the five quintile steps", () => {
    const r = buildPosterData(parseGpx(cases.climb()), opts);
    if (!r.ok) throw new Error("expected ok");
    const steps = new Set(r.poster.paceNorm ?? []);
    for (const v of steps) expect([0, 0.25, 0.5, 0.75, 1]).toContain(v);
  });

  it("keeps normalized pace inside 0..1 even with a GPS spike", () => {
    const r = buildPosterData(parseGpx(cases.spike()), opts);
    if (!r.ok) throw new Error("expected ok");
    for (const v of r.poster.paceNorm ?? []) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("reports a run shorter than the trim", () => {
    const r = buildPosterData(parseGpx(cases.meridian4()), { units: "mi", trimM: 2000 });
    expect(r).toEqual({ ok: false, reason: "too-short" });
  });
});

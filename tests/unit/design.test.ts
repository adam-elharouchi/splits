// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  blockTransform,
  clampOffset,
  defaultDesign,
  defaultDesigns,
  ELEMENT_IDS,
  elementGroups,
  mix,
  parseDesigns,
  PRESETS,
  snap,
} from "../../src/lib/design";
import { serializePoster } from "../../src/lib/export/svg";
import { parseGpx } from "../../src/lib/gpx/parse";
import { buildPosterData } from "../../src/lib/pipeline";
import { fastestSplit } from "../../src/lib/splits";
import { formatElevation, statEntries } from "../../src/lib/stats";
import { cases } from "../helpers/makeGpx";

describe("palettes", () => {
  it("mixes colors", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#112233", "#112233", 0.7)).toBe("#112233");
    expect(mix("bad", "#FFFFFF", 0.5)).toBe("bad");
  });

  it("ships valid, distinct presets for every style", () => {
    for (const style of ["bib", "survey", "swiss"] as const) {
      const ids = PRESETS[style].map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of PRESETS[style]) {
        for (const v of Object.values(p.palette)) expect(v).toMatch(/^#[0-9A-F]{6}$/i);
        expect(p.palette.paper).not.toBe(p.palette.ink);
      }
    }
  });

  it("starts each style on its original palette", () => {
    expect(defaultDesign("bib").palette.accent).toBe("#E2231A");
    expect(defaultDesign("survey").palette.route).toBe("#2F4A3A");
    expect(defaultDesign("swiss").palette.accent).toBe("#E3000F");
  });
});

describe("element groups", () => {
  it("only offers what each poster can draw", () => {
    const ids = (s: "bib" | "survey" | "swiss") =>
      elementGroups(s).flatMap((g) => g.items.map((i) => i.id));
    expect(ids("bib")).toContain("bib");
    expect(ids("bib")).toContain("furniture");
    expect(ids("survey")).not.toContain("bib");
    expect(ids("survey")).toContain("profile");
    expect(ids("swiss")).not.toContain("graticule");
  });
});

describe("layout", () => {
  it("snaps to a 10-unit grid", () => {
    expect(snap(14)).toBe(10);
    expect(snap(-16)).toBe(-20);
  });

  it("always allows an unscaled block at its original spot, even past the margin", () => {
    const bleeding = { x: 60, y: 200, width: 400, height: 100 };
    expect(clampOffset(bleeding, { dx: 0, dy: 0 })).toEqual({ dx: 0, dy: 0 });
    expect(clampOffset(bleeding, { dx: -50, dy: 0 })).toEqual({ dx: 0, dy: 0 });
    expect(clampOffset(bleeding, { dx: 30, dy: 0 })).toEqual({ dx: 30, dy: 0 });
  });

  it("keeps a moved block inside the 80-unit print margin", () => {
    const box = { x: 100, y: 200, width: 400, height: 100 };
    expect(clampOffset(box, { dx: -500, dy: 0 })).toEqual({ dx: -20, dy: 0 });
    expect(clampOffset(box, { dx: 900, dy: 2000 })).toEqual({ dx: 620, dy: 1220 });
    expect(clampOffset(box, { dx: 30, dy: -40 })).toEqual({ dx: 30, dy: -40 });
  });

  it("writes a translate only for moved blocks", () => {
    const d = {
      ...defaultDesign("bib"),
      offsets: { map: { dx: 20, dy: -30 }, band: { dx: 0, dy: 0 } },
    };
    expect(blockTransform(d, "map")).toBe("translate(20 -30)");
    expect(blockTransform(d, "band")).toBeUndefined();
    expect(blockTransform(d, "strip")).toBeUndefined();
  });
});

describe("parseDesigns (local storage)", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parseDesigns(null)).toEqual(defaultDesigns());
    expect(parseDesigns("{not json")).toEqual(defaultDesigns());
    expect(parseDesigns("42")).toEqual(defaultDesigns());
  });

  it("keeps valid fields and drops bad ones", () => {
    const stored = JSON.stringify({
      bib: {
        presetId: null,
        palette: { paper: "#101010", ink: "red", accent: "#00ff00" },
        show: { splits: false, nope: true, date: "yes" },
        offsets: { map: { dx: 40, dy: -20 }, band: { dx: "x", dy: 1 } },
      },
    });
    const d = parseDesigns(stored).bib;
    expect(d.presetId).toBeNull();
    expect(d.palette.paper).toBe("#101010");
    expect(d.palette.ink).toBe(defaultDesign("bib").palette.ink);
    expect(d.palette.accent).toBe("#00FF00");
    expect(d.show.splits).toBe(false);
    expect(d.show.date).toBe(true);
    expect(d.offsets).toEqual({ map: { dx: 40, dy: -20 } });
    expect(parseDesigns(stored).swiss).toEqual(defaultDesign("swiss"));
  });
});

describe("statEntries", () => {
  const all = { ...defaultDesign("bib").show };
  for (const id of ELEMENT_IDS) all[id] = true;

  it("lists every stat the run supports, in order", () => {
    const r = buildPosterData(parseGpx(cases.climb()), { units: "km", trimM: 480 });
    if (!r.ok) throw new Error("expected ok");
    const entries = statEntries(r.poster, all);
    expect(entries.map((e) => e.id)).toEqual([
      "distance",
      "elapsed",
      "moving",
      "avgPace",
      "gain",
      "maxEle",
      "fastest",
      "slowest",
    ]);
    expect(entries.find((e) => e.id === "elapsed")?.value).toBe("25:00");
    expect(entries.find((e) => e.id === "avgPace")?.value).toBe("5:00 /KM");
  });

  it("leaves out stats the file can't provide", () => {
    const r = buildPosterData(parseGpx(cases.noTime()), { units: "mi", trimM: 480 });
    if (!r.ok) throw new Error("expected ok");
    const ids = statEntries(r.poster, all).map((e) => e.id);
    expect(ids).not.toContain("elapsed");
    expect(ids).not.toContain("avgPace");
    expect(ids).not.toContain("fastest");
    expect(ids).toContain("gain");
  });

  it("respects the show toggles", () => {
    const r = buildPosterData(parseGpx(cases.climb()), { units: "km", trimM: 480 });
    if (!r.ok) throw new Error("expected ok");
    const ids = statEntries(r.poster, defaultDesign("bib").show).map((e) => e.id);
    expect(ids).toEqual(["distance", "elapsed", "avgPace"]);
  });

  it("formats elevation in the runner's units", () => {
    expect(formatElevation(100, "mi")).toBe("328 FT");
    expect(formatElevation(1234.4, "km")).toBe("1,234 M");
  });

  it("finds the fastest complete split", () => {
    const mile = 1609.344;
    const s = (index: number, pace: number) => ({
      index,
      distance: mile,
      seconds: pace,
      paceSecPerUnit: pace,
      gain: 0,
    });
    expect(fastestSplit([s(1, 500), s(2, 480), s(3, 510)], "mi")).toBe(2);
  });
});

describe("export strips editing hooks", () => {
  it("removes data-block attributes but keeps the transforms", () => {
    document.body.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1600"><g data-block="map" transform="translate(20 -30)"><rect width="10" height="10"/></g></svg>';
    const svg = document.querySelector("svg");
    if (!svg) throw new Error("no svg");
    const out = serializePoster(svg, "");
    expect(out).not.toContain("data-block");
    expect(out).toContain('transform="translate(20 -30)"');
    expect(svg.querySelector("[data-block]")).not.toBeNull();
  });
});

describe("ariaSummary", () => {
  it("says what, how far, how long, when and where", async () => {
    const { ariaSummary } = await import("../../src/lib/stats");
    const r = buildPosterData(parseGpx(cases.bostonFinish()), { units: "mi", trimM: 480 });
    if (!r.ok) throw new Error("expected ok");
    const labels = [
      { lat: 0, lon: 0, name: "Ashland" },
      { lat: 0, lon: 0, name: "Boston" },
    ];
    expect(ariaSummary({ ...r.poster, labels })).toBe(
      "Boston Marathon, 26.2 mi in 3:31:00, Apr 20, 2026, through Ashland to Boston",
    );
    expect(ariaSummary({ ...r.poster, labels: [] })).toBe(
      "Boston Marathon, 26.2 mi in 3:31:00, Apr 20, 2026",
    );
  });
});

describe("block scale", () => {
  const box = { x: 200, y: 400, width: 400, height: 200 }; // center (400, 500)

  it("scales a box about its anchor", async () => {
    const { scaledBox } = await import("../../src/lib/design");
    expect(scaledBox(box, { dx: 0, dy: 0, s: 2, ax: 400, ay: 500 })).toEqual({
      x: 0,
      y: 300,
      width: 800,
      height: 400,
    });
  });

  it("caps scale so the block still fits inside the margin", async () => {
    const { maxScale, SCALE_MIN } = await import("../../src/lib/design");
    expect(maxScale(box)).toBe(2.5);
    expect(maxScale({ x: 0, y: 0, width: 1000, height: 100 })).toBeCloseTo(1.04, 2);
    expect(maxScale({ x: 0, y: 0, width: 5000, height: 100 })).toBe(SCALE_MIN);
  });

  it("clamps scale and then the move against the scaled box", () => {
    const out = clampOffset(box, { dx: 0, dy: 0, s: 2, ax: 400, ay: 500 });
    // scaled box would start at x = 0, so it gets pushed right to the 80 margin
    expect(out.s).toBe(2);
    expect(out.dx).toBe(80);
    expect(clampOffset(box, { dx: 0, dy: 0, s: 0.1, ax: 400, ay: 500 }).s).toBe(0.5);
  });

  it("writes a center-anchored scale transform", () => {
    const d = {
      ...defaultDesign("swiss"),
      offsets: { map: { dx: 10, dy: 0, s: 1.5, ax: 400, ay: 500 } },
    };
    expect(blockTransform(d, "map")).toBe("translate(410 500) scale(1.5) translate(-400 -500)");
  });

  it("restores scale from storage only with its anchor", () => {
    const stored = JSON.stringify({
      swiss: {
        offsets: {
          map: { dx: 0, dy: 0, s: 9, ax: 1, ay: 2 },
          facts: { dx: 0, dy: 0, s: 1.4 },
        },
      },
    });
    const d = parseDesigns(stored).swiss;
    expect(d.offsets.map).toEqual({ dx: 0, dy: 0, s: 2.5, ax: 1, ay: 2 });
    expect(d.offsets.facts).toEqual({ dx: 0, dy: 0 });
  });
});

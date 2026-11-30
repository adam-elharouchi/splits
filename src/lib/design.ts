import type { PosterStyleId } from "./types";

/**
 * Per-style poster design the runner can change: palette, which elements show,
 * and where each block sits (offsets in viewBox units from its default spot).
 * Pure data + pure functions; persisted locally by the app, never sent anywhere.
 */

export type Palette = {
  paper: string;
  ink: string;
  accent: string;
  route: string;
  muted: string;
};

export type Preset = { id: string; name: string; palette: Palette };

export const ELEMENT_IDS = [
  "title",
  "date",
  "bib",
  "distance",
  "elapsed",
  "moving",
  "avgPace",
  "gain",
  "maxEle",
  "fastest",
  "slowest",
  "splits",
  "markers",
  "labels",
  "profile",
  "graticule",
  "furniture",
] as const;

export type ElementId = (typeof ELEMENT_IDS)[number];

export type ElementGroup = { name: string; items: { id: ElementId; label: string }[] };

export type Offset = { dx: number; dy: number };

export type Design = {
  presetId: string | null; // null once any color is customized
  palette: Palette;
  show: Record<ElementId, boolean>;
  offsets: Record<string, Offset>;
};

export type Designs = Record<PosterStyleId, Design>;

const hex = /^#[0-9a-f]{6}$/i;

/** Blend two #rrggbb colors; t = 0 → a, t = 1 → b. */
export function mix(a: string, b: string, t: number): string {
  if (!hex.test(a) || !hex.test(b)) return a;
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa
    .map((v, i) =>
      Math.round(v + ((pb[i] ?? v) - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
}

const p = (paper: string, ink: string, accent: string, route = ink, muted?: string): Palette => ({
  paper,
  ink,
  accent,
  route,
  muted: muted ?? mix(ink, paper, 0.45),
});

export const PRESETS: Record<PosterStyleId, Preset[]> = {
  bib: [
    {
      id: "classic",
      name: "Race red",
      palette: p("#F4F1EA", "#111111", "#E2231A", "#111111", "#77736B"),
    },
    { id: "navy", name: "Navy", palette: p("#F4F1EA", "#13213C", "#1F4FB0") },
    { id: "forest", name: "Forest", palette: p("#F1EEE4", "#1A1A1A", "#1F6B45") },
    { id: "kraft", name: "Kraft", palette: p("#D9C4A0", "#1E1A16", "#B3261E") },
    { id: "night", name: "Night", palette: p("#151515", "#F2EFE8", "#FF4A3D") },
  ],
  survey: [
    { id: "quad", name: "Quad", palette: p("#EFE6CF", "#3A3A3A", "#8A5A2B", "#2F4A3A") },
    { id: "blueprint", name: "Blueprint", palette: p("#1F3A5F", "#E8EEF4", "#9FB8D0", "#FFFFFF") },
    { id: "sepia", name: "Sepia", palette: p("#E9DCC2", "#4A3B2A", "#9A6B3C", "#6B2E1F") },
    { id: "arctic", name: "Arctic", palette: p("#F2F4F3", "#2B3A42", "#7FA3B5", "#1F5E7A") },
  ],
  swiss: [
    {
      id: "classic",
      name: "Red",
      palette: p("#F5F5F0", "#0A0A0A", "#E3000F", "#0A0A0A", "#8A8A85"),
    },
    { id: "blue", name: "Blue", palette: p("#F5F5F0", "#0A0A0A", "#0047BB") },
    { id: "inverse", name: "Inverse", palette: p("#0A0A0A", "#F5F5F0", "#E3000F") },
    { id: "yellow", name: "Yellow", palette: p("#FFD400", "#0A0A0A", "#E3000F") },
    { id: "mint", name: "Mint", palette: p("#DDEEE3", "#10231A", "#E85D3A") },
  ],
};

/** Toggle groups shown in the design panel, per style (only what that poster can draw). */
export function elementGroups(style: PosterStyleId): ElementGroup[] {
  const identity: ElementGroup = {
    name: "Identity",
    items: [
      { id: "title", label: "Title" },
      { id: "date", label: "Date" },
      ...(style === "bib" ? [{ id: "bib" as const, label: "Bib number" }] : []),
    ],
  };
  const stats: ElementGroup = {
    name: "Stats",
    items: [
      { id: "distance", label: "Distance" },
      { id: "elapsed", label: "Final time" },
      { id: "moving", label: "Moving time" },
      { id: "avgPace", label: "Avg pace" },
      { id: "gain", label: "Elevation gain" },
      { id: "maxEle", label: "Highest point" },
      { id: "fastest", label: "Fastest split" },
      { id: "slowest", label: "Slowest split" },
    ],
  };
  const map: ElementGroup = {
    name: "Map",
    items: [
      { id: "splits", label: "Splits table" },
      { id: "markers", label: "Split markers" },
      { id: "labels", label: "Place names" },
      ...(style === "survey"
        ? [
            { id: "profile" as const, label: "Elevation profile" },
            { id: "graticule" as const, label: "Graticule" },
          ]
        : []),
      ...(style === "bib" ? [{ id: "furniture" as const, label: "Pin holes + perforation" }] : []),
    ],
  };
  return [identity, stats, map];
}

const DEFAULT_SHOW: Record<ElementId, boolean> = {
  title: true,
  date: true,
  bib: true,
  distance: true,
  elapsed: true,
  moving: false,
  avgPace: true,
  gain: false,
  maxEle: false,
  fastest: false,
  slowest: false,
  splits: true,
  markers: true,
  labels: true,
  profile: true,
  graticule: true,
  furniture: true,
};

export function defaultDesign(style: PosterStyleId): Design {
  const first = PRESETS[style][0];
  if (!first) throw new Error(`no presets for ${style}`);
  return {
    presetId: first.id,
    palette: { ...first.palette },
    show: { ...DEFAULT_SHOW },
    offsets: {},
  };
}

export function defaultDesigns(): Designs {
  return {
    bib: defaultDesign("bib"),
    survey: defaultDesign("survey"),
    swiss: defaultDesign("swiss"),
  };
}

/** Snap to a grid in viewBox units. */
export function snap(v: number, grid = 10): number {
  return Math.round(v / grid) * grid;
}

/**
 * Clamp a drag so a block's box (at its default position) plus the offset stays
 * inside the sheet's print margin.
 */
export function clampOffset(
  box: { x: number; y: number; width: number; height: number },
  offset: Offset,
  sheet = { width: 1200, height: 1600 },
  margin = 80,
): Offset {
  const minDx = margin - box.x;
  const maxDx = sheet.width - margin - (box.x + box.width);
  const minDy = margin - box.y;
  const maxDy = sheet.height - margin - (box.y + box.height);
  const clamp = (v: number, lo: number, hi: number) =>
    lo > hi ? 0 : Math.min(hi, Math.max(lo, v));
  return { dx: clamp(offset.dx, minDx, maxDx), dy: clamp(offset.dy, minDy, maxDy) };
}

/** SVG transform for a block, or undefined when it hasn't moved. */
export function blockTransform(design: Design, block: string): string | undefined {
  const o = design.offsets[block];
  return o && (o.dx || o.dy) ? `translate(${o.dx} ${o.dy})` : undefined;
}

// ---------- persistence (local only) ----------

export const STORAGE_KEY = "splits:design:v1";

function readPalette(v: unknown, fallback: Palette): Palette {
  if (!v || typeof v !== "object") return fallback;
  const out = { ...fallback };
  for (const [k, val] of Object.entries(v)) {
    if (
      (k === "paper" || k === "ink" || k === "accent" || k === "route" || k === "muted") &&
      typeof val === "string" &&
      hex.test(val)
    ) {
      out[k] = val.toUpperCase();
    }
  }
  return out;
}

function readDesign(v: unknown, style: PosterStyleId): Design {
  const base = defaultDesign(style);
  if (!v || typeof v !== "object") return base;
  const presetId =
    "presetId" in v && (typeof v.presetId === "string" || v.presetId === null)
      ? v.presetId
      : base.presetId;
  const palette = "palette" in v ? readPalette(v.palette, base.palette) : base.palette;
  const show = { ...base.show };
  if ("show" in v && v.show && typeof v.show === "object") {
    for (const [k, val] of Object.entries(v.show)) {
      const key = ELEMENT_IDS.find((id) => id === k);
      if (key && typeof val === "boolean") show[key] = val;
    }
  }
  const offsets: Record<string, Offset> = {};
  if ("offsets" in v && v.offsets && typeof v.offsets === "object") {
    for (const [k, val] of Object.entries(v.offsets)) {
      if (val && typeof val === "object" && "dx" in val && "dy" in val) {
        const { dx, dy } = val;
        if (
          typeof dx === "number" &&
          typeof dy === "number" &&
          Number.isFinite(dx) &&
          Number.isFinite(dy)
        ) {
          offsets[k] = { dx, dy };
        }
      }
    }
  }
  return { presetId, palette, show, offsets };
}

/** Parse stored designs defensively; anything unknown falls back to defaults. */
export function parseDesigns(raw: string | null): Designs {
  if (!raw) return defaultDesigns();
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return defaultDesigns();
    const get = (k: PosterStyleId) =>
      k in v ? Object.entries(v).find(([key]) => key === k)?.[1] : undefined;
    return {
      bib: readDesign(get("bib"), "bib"),
      survey: readDesign(get("survey"), "survey"),
      swiss: readDesign(get("swiss"), "swiss"),
    };
  } catch {
    return defaultDesigns();
  }
}

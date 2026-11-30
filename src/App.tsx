import { useEffect, useMemo, useReducer, useRef, type PointerEvent } from "react";
import bostonUrl from "../fixtures/boston-2026.gpx?url";
import { BibField } from "./components/BibField";
import { DesignPanel } from "./components/DesignPanel";
import { Dropzone } from "./components/Dropzone";
import { ExportBar } from "./components/ExportBar";
import { ProofSpec } from "./components/ProofSpec";
import { ProofTable } from "./components/ProofTable";
import { StylePicker } from "./components/StylePicker";
import { TrimControl, trimMaxM } from "./components/TrimControl";
import { UnitToggle } from "./components/UnitToggle";
import {
  download,
  exportErrorMessage,
  exportFileName,
  posterPng,
  posterSvgFile,
} from "./lib/export/poster";
import { isIOS, PNG_SIZE } from "./lib/export/png";
import {
  clampOffset,
  defaultDesign,
  mix,
  parseDesigns,
  PRESETS,
  snap,
  STORAGE_KEY,
  type Designs,
  type ElementId,
  type Offset,
  type Palette,
} from "./lib/design";
import { abortableSleep, createGeocoder } from "./lib/geocode/nominatim";
import { GpxError, parseGpx } from "./lib/gpx/parse";
import { trimByDistance } from "./lib/gpx/trim";
import { buildPosterData } from "./lib/pipeline";
import { defaultTitle } from "./lib/title";
import {
  METERS_PER_UNIT,
  type Label,
  type ParsedTrack,
  type PosterProps,
  type Units,
} from "./lib/types";
import { Bib } from "./posters/Bib";
import { Survey } from "./posters/Survey";
import { Swiss } from "./posters/Swiss";
import type { PosterStyleId } from "./posters/types";

export type Source = { name: string; kind: "fixture" | "file" };

export type PlacesStatus = "idle" | "loading" | "done" | "failed";

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** One geocoder for the session: its cache and rate limit span every poster. */
const geocoder = createGeocoder({
  fetch: (url, init) => fetch(url, init),
  storage: safeStorage(),
  now: () => Date.now(),
  sleep: abortableSleep,
});

const GEOCODE_DEBOUNCE_MS = 600;
const PNG_SUPPORTED = !isIOS(navigator);

/** The demo fixture is Adam's own race; his bib pre-fills the field. */
const BOSTON_BIB = "33266";
const DEFAULT_TRIM_M = 0.3 * METERS_PER_UNIT.mi;

type State = {
  source: Source | null;
  parsed: ParsedTrack | null;
  loading: boolean;
  error: string | null;
  style: PosterStyleId;
  units: Units;
  trimM: number;
  bib: string;
  labels: Label[];
  city: string | null;
  places: PlacesStatus;
  exportBusy: boolean;
  exportStatus: string | null;
  designs: Designs;
};

type Action =
  | { type: "loadStart"; source: Source }
  | { type: "loaded"; parsed: ParsedTrack }
  | { type: "failed"; message: string }
  | { type: "clear" }
  | { type: "setStyle"; style: PosterStyleId }
  | { type: "setUnits"; units: Units }
  | { type: "setTrim"; trimM: number }
  | { type: "setBib"; bib: string }
  | { type: "placesStart" }
  | { type: "placesDone"; labels: Label[]; city: string | null }
  | { type: "placesFailed" }
  | { type: "export"; busy: boolean; status: string | null }
  | { type: "preset"; presetId: string }
  | { type: "color"; key: Exclude<keyof Palette, "muted">; value: string }
  | { type: "toggle"; id: ElementId; on: boolean }
  | { type: "offset"; block: string; offset: Offset }
  | { type: "resetLayout" }
  | { type: "resetDesign" };

const noPlaces: Pick<State, "labels" | "city" | "places"> = {
  labels: [],
  city: null,
  places: "idle",
};

const initial: State = {
  source: null,
  parsed: null,
  loading: false,
  error: null,
  style: "bib",
  units: "mi",
  trimM: DEFAULT_TRIM_M,
  bib: "",
  ...noPlaces,
  exportBusy: false,
  exportStatus: null,
  designs: parseDesigns(readStoredDesigns()),
};

function readStoredDesigns(): string | null {
  try {
    return safeStorage()?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Apply a change to the current style's design; any change clears a stale export status. */
function withDesign(
  state: State,
  change: (d: State["designs"][PosterStyleId]) => State["designs"][PosterStyleId],
): State {
  return {
    ...state,
    exportStatus: null,
    designs: { ...state.designs, [state.style]: change(state.designs[state.style]) },
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loadStart":
      return {
        ...state,
        source: action.source,
        loading: true,
        error: null,
        exportStatus: null,
        bib: action.source.kind === "fixture" ? BOSTON_BIB : "",
        ...noPlaces,
      };
    case "loaded":
      return { ...state, parsed: action.parsed, loading: false };
    case "failed":
      return { ...state, parsed: null, source: null, loading: false, error: action.message };
    case "clear":
      return { ...state, parsed: null, source: null, error: null, bib: "", ...noPlaces };
    case "setStyle":
      return { ...state, style: action.style, exportStatus: null };
    case "setUnits":
      return {
        ...state,
        units: action.units,
        trimM: Math.min(state.trimM, trimMaxM(action.units)),
        exportStatus: null,
      };
    case "setTrim":
      return { ...state, trimM: action.trimM, ...noPlaces, exportStatus: null };
    case "setBib":
      return { ...state, bib: action.bib, exportStatus: null };
    case "placesStart":
      return { ...state, places: "loading" };
    case "placesDone":
      return { ...state, labels: action.labels, city: action.city, places: "done" };
    case "placesFailed":
      return { ...state, labels: [], places: "failed" };
    case "export":
      return { ...state, exportBusy: action.busy, exportStatus: action.status };
    case "preset": {
      const preset = PRESETS[state.style].find((p) => p.id === action.presetId);
      if (!preset) return state;
      return withDesign(state, (d) => ({
        ...d,
        presetId: preset.id,
        palette: { ...preset.palette },
      }));
    }
    case "color":
      return withDesign(state, (d) => {
        const palette = { ...d.palette, [action.key]: action.value };
        if (action.key === "ink" || action.key === "paper") {
          palette.muted = mix(palette.ink, palette.paper, 0.45);
        }
        return { ...d, presetId: null, palette };
      });
    case "toggle":
      return withDesign(state, (d) => ({ ...d, show: { ...d.show, [action.id]: action.on } }));
    case "offset":
      return withDesign(state, (d) => ({
        ...d,
        offsets: { ...d.offsets, [action.block]: action.offset },
      }));
    case "resetLayout":
      return withDesign(state, (d) => ({ ...d, offsets: {} }));
    case "resetDesign":
      return withDesign(state, () => defaultDesign(state.style));
  }
}

function errorMessage(e: unknown): string {
  if (e instanceof GpxError) return e.message;
  return "Could not read that file.";
}

function Poster({ style, props }: { style: PosterStyleId; props: PosterProps }) {
  if (style === "survey") return <Survey {...props} />;
  if (style === "swiss") return <Swiss {...props} />;
  return <Bib {...props} />;
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initial);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    block: string;
    x: number;
    y: number;
    base: Offset;
    box: { x: number; y: number; width: number; height: number };
    scale: number;
  } | null>(null);

  // Remember designs on this device only.
  const { designs } = state;
  useEffect(() => {
    try {
      safeStorage()?.setItem(STORAGE_KEY, JSON.stringify(designs));
    } catch {
      // storage full or disabled: designs just won't persist
    }
  }, [designs]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!(e.target instanceof Element)) return;
    const el = e.target.closest("[data-block]");
    const svg = sheetRef.current?.querySelector("svg");
    if (!(el instanceof SVGGraphicsElement) || !svg) return;
    const block = el.getAttribute("data-block");
    if (!block) return;
    const bbox = el.getBBox();
    dragRef.current = {
      block,
      x: e.clientX,
      y: e.clientY,
      base: state.designs[state.style].offsets[block] ?? { dx: 0, dy: 0 },
      box: { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height },
      scale: 1200 / svg.getBoundingClientRect().width,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add("is-dragging");
    e.preventDefault();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const raw = {
      dx: snap(d.base.dx + (e.clientX - d.x) * d.scale),
      dy: snap(d.base.dy + (e.clientY - d.y) * d.scale),
    };
    const offset = clampOffset(d.box, raw);
    const current = state.designs[state.style].offsets[d.block];
    if (!current || current.dx !== offset.dx || current.dy !== offset.dy) {
      dispatch({ type: "offset", block: d.block, offset });
    }
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    e.currentTarget.classList.remove("is-dragging");
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const load = async (source: Source, read: () => Promise<string>) => {
    dispatch({ type: "loadStart", source });
    try {
      const parsed = parseGpx(await read());
      dispatch({ type: "loaded", parsed });
    } catch (e) {
      dispatch({ type: "failed", message: errorMessage(e) });
    }
  };

  const loadFixture = () =>
    load({ name: "boston-2026.gpx", kind: "fixture" }, async () => {
      const res = await fetch(bostonUrl);
      if (!res.ok) throw new Error(`fixture ${res.status}`);
      return res.text();
    });

  const loadFile = (file: File) => load({ name: file.name, kind: "file" }, () => file.text());

  const result = useMemo(
    () =>
      state.parsed
        ? buildPosterData(state.parsed, { units: state.units, trimM: state.trimM })
        : null,
    [state.parsed, state.units, state.trimM],
  );

  // Place labels: looked up after the poster renders, from TRIMMED points only.
  const { parsed, trimM } = state;
  useEffect(() => {
    if (!parsed) return;
    const trimmed = trimByDistance(parsed.points, parsed.segmentStarts, trimM, trimM);
    if (!trimmed.ok) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      dispatch({ type: "placesStart" });
      geocoder
        .labelsFor(trimmed.points, controller.signal)
        .then(({ labels, city }) => dispatch({ type: "placesDone", labels, city }))
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) {
            dispatch({ type: "placesFailed" });
          }
        });
    }, GEOCODE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsed, trimM]);

  const tooShort = result !== null && !result.ok;
  const poster: PosterProps | null = result?.ok
    ? {
        ...result.poster,
        bib: state.bib || null,
        labels: state.labels,
        design: state.designs[state.style],
        title: result.race
          ? result.poster.title
          : defaultTitle({
              race: null,
              gpxName: state.parsed?.name ?? null,
              city: state.city,
              date: result.poster.stats.date,
            }),
      }
    : null;
  const runExport = async (kind: "png" | "svg") => {
    const svg = sheetRef.current?.querySelector("svg");
    if (!svg || !poster) return;
    const name = exportFileName(poster.title, state.style, kind);
    const pendingNote = state.places === "loading" ? " · places were still loading" : "";
    dispatch({ type: "export", busy: true, status: "Embedding fonts" });
    try {
      const file = await posterSvgFile(svg, state.style);
      if (kind === "svg") {
        download(new Blob([file], { type: "image/svg+xml" }), name);
        dispatch({ type: "export", busy: false, status: `Saved ${name}${pendingNote}` });
        return;
      }
      dispatch({
        type: "export",
        busy: true,
        status: `Rendering ${PNG_SIZE.width} × ${PNG_SIZE.height}`,
      });
      download(await posterPng(file), name);
      dispatch({
        type: "export",
        busy: false,
        status: `Saved ${name} · ${PNG_SIZE.width} × ${PNG_SIZE.height}${pendingNote}`,
      });
    } catch (e) {
      dispatch({ type: "export", busy: false, status: exportErrorMessage(e) });
    }
  };

  const exportStatus = !poster
    ? "No proof on the table"
    : (state.exportStatus ??
      (PNG_SUPPORTED ? "Ready to export" : "PNG needs a desktop browser · use SVG"));

  const note = state.loading
    ? "Reading GPX"
    : tooShort
      ? "This run is shorter than the privacy trim. Lower TRIM START/END."
      : state.error;

  const sheet = poster ? (
    <Poster style={state.style} props={poster} />
  ) : (
    <Dropzone note={note} busy={state.loading} onSample={loadFixture} onFile={loadFile} />
  );

  return (
    <ProofTable
      sheetRef={sheetRef}
      sheetHandlers={
        poster
          ? { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag }
          : undefined
      }
      hasProof={poster !== null}
      sheet={sheet}
      controls={
        <>
          <StylePicker
            value={state.style}
            onChange={(style) => dispatch({ type: "setStyle", style })}
          />
          {state.style === "bib" && (
            <BibField value={state.bib} onChange={(bib) => dispatch({ type: "setBib", bib })} />
          )}
          <div className="field-row">
            <UnitToggle
              value={state.units}
              onChange={(units) => dispatch({ type: "setUnits", units })}
            />
            <TrimControl
              trimM={state.trimM}
              units={state.units}
              onChange={(trimM) => dispatch({ type: "setTrim", trimM })}
            />
          </div>
          {tooShort && (
            <p className="status" role="status">
              {note}
            </p>
          )}
          {poster && (
            <DesignPanel
              style={state.style}
              design={state.designs[state.style]}
              onPreset={(presetId) => dispatch({ type: "preset", presetId })}
              onColor={(key, value) => dispatch({ type: "color", key, value })}
              onToggle={(id, on) => dispatch({ type: "toggle", id, on })}
              onResetLayout={() => dispatch({ type: "resetLayout" })}
              onResetDesign={() => dispatch({ type: "resetDesign" })}
            />
          )}
          <ProofSpec
            proof={poster}
            source={state.source}
            places={state.places}
            onClear={() => dispatch({ type: "clear" })}
          />
          <ExportBar
            ready={poster !== null}
            busy={state.exportBusy}
            pngSupported={PNG_SUPPORTED}
            status={exportStatus}
            onPng={() => void runExport("png")}
            onSvg={() => void runExport("svg")}
          />
        </>
      }
    />
  );
}

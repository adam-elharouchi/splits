import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import bostonUrl from "../fixtures/boston-2026.gpx?url";
import { BibField } from "./components/BibField";
import { DesignPanel } from "./components/DesignPanel";
import { LibraryPanel } from "./components/LibraryPanel";
import { Dropzone } from "./components/Dropzone";
import { ExportBar } from "./components/ExportBar";
import { ProofSpec } from "./components/ProofSpec";
import { ProofTable, type ProofView } from "./components/ProofTable";
import { Replay } from "./components/Replay";
import { WallPreview } from "./components/WallPreview";
import { StylePicker } from "./components/StylePicker";
import { TitleField } from "./components/TitleField";
import { TrimControl, trimMaxM } from "./components/TrimControl";
import { UnitToggle } from "./components/UnitToggle";
import {
  download,
  exportErrorMessage,
  exportFileName,
  posterPng,
  posterSvgFile,
  posterThumb,
} from "./lib/export/poster";
import {
  indexedDbStore,
  makeSaved,
  restorePoster,
  updateSaved,
  type SavedPoster,
} from "./lib/library";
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

export type Source = { name: string; kind: "fixture" | "file" | "saved" };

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
const library = indexedDbStore();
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
  /** Runner's own title; empty uses the automatic one. */
  titleOverride: string;
  labels: Label[];
  city: string | null;
  places: PlacesStatus;
  exportBusy: boolean;
  exportStatus: string | null;
  designs: Designs;
  /** Entries in "My posters", newest first. */
  shelf: SavedPoster[];
  /** The library entry on the table, when one was opened or saved. */
  saved: SavedPoster | null;
  shelfBusy: boolean;
  shelfStatus: string | null;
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
  | { type: "setTitle"; title: string }
  | { type: "placesStart" }
  | { type: "placesDone"; labels: Label[]; city: string | null }
  | { type: "placesFailed" }
  | { type: "export"; busy: boolean; status: string | null }
  | { type: "preset"; presetId: string }
  | { type: "color"; key: Exclude<keyof Palette, "muted">; value: string }
  | { type: "toggle"; id: ElementId; on: boolean }
  | { type: "offset"; block: string; offset: Offset }
  | { type: "resetLayout" }
  | { type: "resetDesign" }
  | { type: "shelfLoaded"; items: SavedPoster[] }
  | { type: "shelfBusy"; busy: boolean; status: string | null }
  | { type: "shelfPut"; entry: SavedPoster }
  | { type: "shelfRemoved"; id: string }
  | { type: "openSaved"; entry: SavedPoster };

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
  titleOverride: "",
  ...noPlaces,
  exportBusy: false,
  exportStatus: null,
  designs: parseDesigns(readStoredDesigns()),
  shelf: [],
  saved: null,
  shelfBusy: false,
  shelfStatus: null,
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
        titleOverride: "",
        saved: null,
        shelfStatus: null,
        ...noPlaces,
      };
    case "loaded":
      return { ...state, parsed: action.parsed, loading: false };
    case "failed":
      return { ...state, parsed: null, source: null, loading: false, error: action.message };
    case "clear":
      return {
        ...state,
        parsed: null,
        source: null,
        error: null,
        bib: "",
        titleOverride: "",
        saved: null,
        shelfStatus: null,
        ...noPlaces,
      };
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
    case "setTitle":
      return { ...state, titleOverride: action.title, exportStatus: null };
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
    case "shelfLoaded":
      return { ...state, shelf: action.items };
    case "shelfBusy":
      return { ...state, shelfBusy: action.busy, shelfStatus: action.status };
    case "shelfPut":
      return {
        ...state,
        shelf: [action.entry, ...state.shelf.filter((e) => e.id !== action.entry.id)],
        saved: action.entry,
        shelfBusy: false,
        shelfStatus:
          state.places === "loading"
            ? "Saved to My posters · places were still loading, update once they appear"
            : "Saved to My posters",
      };
    case "shelfRemoved":
      return {
        ...state,
        shelf: state.shelf.filter((e) => e.id !== action.id),
        shelfStatus: "Removed from My posters",
      };
    case "openSaved": {
      const e = action.entry;
      return {
        ...state,
        parsed: null,
        loading: false,
        error: null,
        source: { name: e.sourceName, kind: "saved" },
        saved: e,
        style: e.style,
        units: e.units,
        trimM: e.trimM,
        bib: e.bib,
        titleOverride: "",
        labels: e.base.labels,
        city: null,
        places: "done",
        exportStatus: null,
        shelfStatus: null,
        designs: { ...state.designs, [e.style]: e.design },
      };
    }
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
  const [view, setView] = useState<ProofView>("proof");
  const dragRef = useRef<{
    mode: "move" | "resize";
    block: string;
    x: number;
    y: number;
    base: Offset;
    box: { x: number; y: number; width: number; height: number };
    scale: number;
    center: { x: number; y: number };
    d0: number;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Remember designs on this device only.
  const { designs } = state;
  useEffect(() => {
    try {
      safeStorage()?.setItem(STORAGE_KEY, JSON.stringify(designs));
    } catch {
      // storage full or disabled: designs just won't persist
    }
  }, [designs]);

  /** The selected block's element and its unscaled box, read from the live poster. */
  const blockElement = (block: string) => {
    const el = sheetRef.current?.querySelector(`[data-block="${block}"]`);
    return el instanceof SVGGraphicsElement ? el : null;
  };

  const beginGesture = (
    e: PointerEvent<HTMLElement>,
    block: string,
    mode: "move" | "resize",
  ): boolean => {
    const el = blockElement(block);
    const svg = sheetRef.current?.querySelector("svg");
    if (!el || !svg) return false;
    const bbox = el.getBBox();
    const r = el.getBoundingClientRect();
    const center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const base = state.designs[state.style].offsets[block] ?? { dx: 0, dy: 0 };
    dragRef.current = {
      mode,
      block,
      x: e.clientX,
      y: e.clientY,
      base: {
        ...base,
        ax: base.ax ?? bbox.x + bbox.width / 2,
        ay: base.ay ?? bbox.y + bbox.height / 2,
      },
      box: { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height },
      scale: 1200 / svg.getBoundingClientRect().width,
      center,
      d0: Math.max(8, Math.hypot(e.clientX - center.x, e.clientY - center.y)),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetRef.current?.classList.add("is-dragging");
    e.preventDefault();
    return true;
  };

  /** Block under the pointer: a painted shape first, else the smallest block box containing it. */
  const blockAt = (e: PointerEvent<HTMLElement>): string | null => {
    if (e.target instanceof Element) {
      const hit = e.target.closest("[data-block]")?.getAttribute("data-block");
      if (hit) return hit;
    }
    let best: { name: string; area: number } | null = null;
    for (const el of sheetRef.current?.querySelectorAll("[data-block]") ?? []) {
      const r = el.getBoundingClientRect();
      const inside =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      const name = el.getAttribute("data-block");
      if (inside && name && (!best || r.width * r.height < best.area)) {
        best = { name, area: r.width * r.height };
      }
    }
    return best?.name ?? null;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const block = blockAt(e);
    setSelected(block);
    if (block) beginGesture(e, block, "move");
  };

  const onResizeStart = (e: PointerEvent<HTMLSpanElement>) => {
    if (selected) beginGesture(e, selected, "resize");
    e.stopPropagation();
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d) return;
    let next: Offset;
    if (d.mode === "move") {
      next = {
        ...d.base,
        dx: snap(d.base.dx + (e.clientX - d.x) * d.scale),
        dy: snap(d.base.dy + (e.clientY - d.y) * d.scale),
      };
    } else {
      const dist = Math.hypot(e.clientX - d.center.x, e.clientY - d.center.y);
      const s0 = d.base.s ?? 1;
      next = { ...d.base, s: Math.round(((s0 * dist) / d.d0) * 20) / 20 };
    }
    const offset = clampOffset(d.box, next);
    const current = state.designs[state.style].offsets[d.block];
    if (
      !current ||
      current.dx !== offset.dx ||
      current.dy !== offset.dy ||
      (current.s ?? 1) !== (offset.s ?? 1)
    ) {
      dispatch({ type: "offset", block: d.block, offset });
    }
  };

  const endDrag = (e: PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    sheetRef.current?.classList.remove("is-dragging");
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  /** Keyboard / panel path: set scale or nudge the selected block. */
  const adjustSelected = (change: (o: Offset) => Offset) => {
    if (!selected) return;
    const el = blockElement(selected);
    if (!el) return;
    const bbox = el.getBBox();
    const box = { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height };
    const base = state.designs[state.style].offsets[selected] ?? { dx: 0, dy: 0 };
    const anchored: Offset = {
      ...base,
      ax: base.ax ?? box.x + box.width / 2,
      ay: base.ay ?? box.y + box.height / 2,
    };
    dispatch({ type: "offset", block: selected, offset: clampOffset(box, change(anchored)) });
  };

  // Keep the selection frame on the selected block (DOM-positioned; no React state).
  useLayoutEffect(() => {
    const frame = overlayRef.current;
    const wrap = sheetRef.current?.parentElement;
    if (!frame || !wrap) return;
    const el = selected ? sheetRef.current?.querySelector(`[data-block="${selected}"]`) : null;
    if (!el) {
      frame.hidden = true;
      return;
    }
    const r = el.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    frame.hidden = false;
    frame.style.left = `${r.left - w.left}px`;
    frame.style.top = `${r.top - w.top}px`;
    frame.style.width = `${r.width}px`;
    frame.style.height = `${r.height}px`;
  });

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

  // Load the shelf once.
  useEffect(() => {
    library
      .list()
      .then((items) => dispatch({ type: "shelfLoaded", items }))
      .catch(() => dispatch({ type: "shelfLoaded", items: [] }));
  }, []);

  const tooShort = result !== null && !result.ok;
  const fromShelf: PosterProps | null =
    state.saved && !state.parsed
      ? {
          ...restorePoster(state.saved, state.units),
          bib: state.bib || null,
          design: state.designs[state.style],
        }
      : null;
  const autoPoster: PosterProps | null =
    fromShelf ??
    (result?.ok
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
      : null);
  const poster: PosterProps | null = autoPoster
    ? { ...autoPoster, title: state.titleOverride.trim() || autoPoster.title }
    : null;

  const saveToShelf = async () => {
    const svg = sheetRef.current?.querySelector("svg");
    if (!poster) return;
    dispatch({ type: "shelfBusy", busy: true, status: "Saving" });
    const thumb = svg ? await posterThumb(svg, state.style).catch(() => "") : "";
    const design = state.designs[state.style];
    const entry = state.saved
      ? updateSaved(state.saved, {
          design,
          style: state.style,
          units: state.units,
          bib: state.bib,
          title: poster.title,
          thumb: thumb || state.saved.thumb,
        })
      : state.parsed
        ? makeSaved({
            parsed: state.parsed,
            title: poster.title,
            labels: state.labels,
            sourceName: state.source?.name ?? "run.gpx",
            style: state.style,
            units: state.units,
            trimM: state.trimM,
            bib: state.bib,
            design,
            thumb,
          })
        : null;
    if (!entry) {
      dispatch({ type: "shelfBusy", busy: false, status: "Nothing to save" });
      return;
    }
    try {
      await library.put(entry);
      dispatch({ type: "shelfPut", entry });
    } catch {
      dispatch({ type: "shelfBusy", busy: false, status: "This browser blocked saving" });
    }
  };

  const openFromShelf = (id: string) => {
    const entry = state.shelf.find((e) => e.id === id);
    if (entry) dispatch({ type: "openSaved", entry });
  };

  const deleteFromShelf = async (id: string) => {
    try {
      await library.remove(id);
      dispatch({ type: "shelfRemoved", id });
    } catch {
      dispatch({ type: "shelfBusy", busy: false, status: "Could not delete" });
    }
  };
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
    : view !== "proof"
      ? "Switch to PROOF to export or save"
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
      sheetOverlay={
        <div ref={overlayRef} className="block-select" hidden>
          <span className="block-select__name">{selected?.toUpperCase()}</span>
          <span
            className="block-select__handle"
            aria-hidden="true"
            onPointerDown={onResizeStart}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />
        </div>
      }
      views={
        poster
          ? {
              current: view,
              onChange: setView,
              content:
                view === "wall" ? (
                  <WallPreview>
                    <Poster style={state.style} props={poster} />
                  </WallPreview>
                ) : (
                  <div className="sheet-wrap">
                    <Replay poster={poster} />
                  </div>
                ),
            }
          : undefined
      }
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
            onChange={(style) => {
              setSelected(null);
              dispatch({ type: "setStyle", style });
            }}
          />
          {autoPoster && (
            <TitleField
              value={state.titleOverride}
              placeholder={autoPoster.title}
              onChange={(title) => dispatch({ type: "setTitle", title })}
            />
          )}
          {state.style === "bib" && (
            <BibField value={state.bib} onChange={(bib) => dispatch({ type: "setBib", bib })} />
          )}
          <div className="field-row">
            <UnitToggle
              value={state.units}
              onChange={(units) => dispatch({ type: "setUnits", units })}
            />
            <TrimControl
              disabled={fromShelf !== null}
              trimM={state.trimM}
              units={state.units}
              onChange={(trimM) => dispatch({ type: "setTrim", trimM })}
            />
          </div>
          {poster && (
            <DesignPanel
              style={state.style}
              design={state.designs[state.style]}
              onPreset={(presetId) => dispatch({ type: "preset", presetId })}
              onColor={(key, value) => dispatch({ type: "color", key, value })}
              onToggle={(id, on) => dispatch({ type: "toggle", id, on })}
              onResetLayout={() => dispatch({ type: "resetLayout" })}
              onResetDesign={() => {
                setSelected(null);
                dispatch({ type: "resetDesign" });
              }}
              selected={
                selected && view === "proof"
                  ? {
                      name: selected,
                      scale: state.designs[state.style].offsets[selected]?.s ?? 1,
                    }
                  : null
              }
              onScale={(sc) => adjustSelected((o) => ({ ...o, s: sc }))}
              onNudge={(dx, dy) => adjustSelected((o) => ({ ...o, dx: o.dx + dx, dy: o.dy + dy }))}
              onResetBlock={() => {
                if (selected)
                  dispatch({ type: "offset", block: selected, offset: { dx: 0, dy: 0 } });
              }}
            />
          )}
          <LibraryPanel
            items={state.shelf}
            activeId={state.saved?.id ?? null}
            canSave={poster !== null && view === "proof"}
            busy={state.shelfBusy}
            status={state.shelfStatus}
            onSave={() => void saveToShelf()}
            onOpen={openFromShelf}
            onDelete={(id) => void deleteFromShelf(id)}
          />
          <ProofSpec
            proof={poster}
            source={state.source}
            places={state.places}
            onClear={() => dispatch({ type: "clear" })}
          />
          <ExportBar
            ready={poster !== null && view === "proof"}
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

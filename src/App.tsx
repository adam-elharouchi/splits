import { useMemo, useReducer } from "react";
import bostonUrl from "../fixtures/boston-2026.gpx?url";
import { Dropzone } from "./components/Dropzone";
import { ExportBar } from "./components/ExportBar";
import { ProofSpec } from "./components/ProofSpec";
import { ProofTable } from "./components/ProofTable";
import { StylePicker } from "./components/StylePicker";
import { GpxError, parseGpx } from "./lib/gpx/parse";
import { buildPosterData } from "./lib/pipeline";
import { METERS_PER_UNIT, type ParsedTrack, type Units } from "./lib/types";
import { Bib } from "./posters/Bib";
import type { PosterStyleId } from "./posters/types";

export type Source = { name: string; kind: "fixture" | "file" };

type State = {
  source: Source | null;
  parsed: ParsedTrack | null;
  loading: boolean;
  error: string | null;
  style: PosterStyleId;
  units: Units;
  trimM: number;
};

type Action =
  | { type: "loadStart"; source: Source }
  | { type: "loaded"; parsed: ParsedTrack }
  | { type: "failed"; message: string }
  | { type: "clear" }
  | { type: "setStyle"; style: PosterStyleId };

const DEFAULT_TRIM_M = 0.3 * METERS_PER_UNIT.mi;

const initial: State = {
  source: null,
  parsed: null,
  loading: false,
  error: null,
  style: "bib",
  units: "mi",
  trimM: DEFAULT_TRIM_M,
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loadStart":
      return { ...state, source: action.source, loading: true, error: null };
    case "loaded":
      return { ...state, parsed: action.parsed, loading: false };
    case "failed":
      return { ...state, parsed: null, source: null, loading: false, error: action.message };
    case "clear":
      return { ...state, parsed: null, source: null, error: null };
    case "setStyle":
      return { ...state, style: action.style };
  }
}

function errorMessage(e: unknown): string {
  if (e instanceof GpxError) return e.message;
  return "Could not read that file.";
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initial);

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

  const tooShort = result !== null && !result.ok;
  const poster = result?.ok ? result.poster : null;
  const note = state.loading
    ? "Reading GPX"
    : tooShort
      ? "This run is shorter than the privacy trim. Try a longer file."
      : state.error;

  const sheet = poster ? (
    <Bib {...poster} />
  ) : (
    <Dropzone note={note} busy={state.loading} onSample={loadFixture} onFile={loadFile} />
  );

  return (
    <ProofTable
      hasProof={poster !== null}
      sheet={sheet}
      controls={
        <>
          <StylePicker
            value={state.style}
            onChange={(style) => dispatch({ type: "setStyle", style })}
          />
          <ProofSpec
            proof={poster}
            source={state.source}
            onClear={() => dispatch({ type: "clear" })}
          />
          <ExportBar
            ready={false}
            status={poster ? "Export is not wired in this build" : "No proof on the table"}
          />
        </>
      }
    />
  );
}

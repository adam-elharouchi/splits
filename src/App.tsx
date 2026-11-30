import { useMemo, useReducer } from "react";
import bostonUrl from "../fixtures/boston-2026.gpx?url";
import { BibField } from "./components/BibField";
import { Dropzone } from "./components/Dropzone";
import { ExportBar } from "./components/ExportBar";
import { ProofSpec } from "./components/ProofSpec";
import { ProofTable } from "./components/ProofTable";
import { StylePicker } from "./components/StylePicker";
import { TrimControl, trimMaxM } from "./components/TrimControl";
import { UnitToggle } from "./components/UnitToggle";
import { GpxError, parseGpx } from "./lib/gpx/parse";
import { buildPosterData } from "./lib/pipeline";
import { METERS_PER_UNIT, type ParsedTrack, type PosterProps, type Units } from "./lib/types";
import { Bib } from "./posters/Bib";
import { Survey } from "./posters/Survey";
import { Swiss } from "./posters/Swiss";
import type { PosterStyleId } from "./posters/types";

export type Source = { name: string; kind: "fixture" | "file" };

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
};

type Action =
  | { type: "loadStart"; source: Source }
  | { type: "loaded"; parsed: ParsedTrack }
  | { type: "failed"; message: string }
  | { type: "clear" }
  | { type: "setStyle"; style: PosterStyleId }
  | { type: "setUnits"; units: Units }
  | { type: "setTrim"; trimM: number }
  | { type: "setBib"; bib: string };

const initial: State = {
  source: null,
  parsed: null,
  loading: false,
  error: null,
  style: "bib",
  units: "mi",
  trimM: DEFAULT_TRIM_M,
  bib: "",
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loadStart":
      return {
        ...state,
        source: action.source,
        loading: true,
        error: null,
        bib: action.source.kind === "fixture" ? BOSTON_BIB : "",
      };
    case "loaded":
      return { ...state, parsed: action.parsed, loading: false };
    case "failed":
      return { ...state, parsed: null, source: null, loading: false, error: action.message };
    case "clear":
      return { ...state, parsed: null, source: null, error: null, bib: "" };
    case "setStyle":
      return { ...state, style: action.style };
    case "setUnits":
      return {
        ...state,
        units: action.units,
        trimM: Math.min(state.trimM, trimMaxM(action.units)),
      };
    case "setTrim":
      return { ...state, trimM: action.trimM };
    case "setBib":
      return { ...state, bib: action.bib };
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
  const poster: PosterProps | null = result?.ok
    ? { ...result.poster, bib: state.bib || null }
    : null;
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

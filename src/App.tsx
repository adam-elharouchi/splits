import { useReducer } from "react";
import { Dropzone } from "./components/Dropzone";
import { ExportBar } from "./components/ExportBar";
import { ProofSpec } from "./components/ProofSpec";
import { ProofTable } from "./components/ProofTable";
import { StylePicker } from "./components/StylePicker";
import { fakeRun } from "./dev/fakeRun";
import { Bib } from "./posters/Bib";
import type { PosterProps, PosterStyleId } from "./posters/types";

type State = {
  proof: PosterProps | null;
  style: PosterStyleId;
  note: string | null;
};

type Action =
  { type: "loadSample" } | { type: "fileDropped" } | { type: "setStyle"; style: PosterStyleId };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loadSample":
      return { ...state, proof: fakeRun("mi"), note: null };
    case "fileDropped":
      return { ...state, note: "GPX parsing is not wired in this build. Try the sample." };
    case "setStyle":
      return { ...state, style: action.style };
  }
}

export function App() {
  const [state, dispatch] = useReducer(reducer, { proof: null, style: "bib", note: null });

  const sheet = state.proof ? (
    <Bib {...state.proof} />
  ) : (
    <Dropzone
      note={state.note}
      onSample={() => dispatch({ type: "loadSample" })}
      onFile={() => dispatch({ type: "fileDropped" })}
    />
  );

  return (
    <ProofTable
      hasProof={state.proof !== null}
      sheet={sheet}
      controls={
        <>
          <StylePicker
            value={state.style}
            onChange={(style) => dispatch({ type: "setStyle", style })}
          />
          <ProofSpec proof={state.proof} />
          <ExportBar
            ready={false}
            status={state.proof ? "Export is not wired in this build" : "No proof on the table"}
          />
        </>
      }
    />
  );
}

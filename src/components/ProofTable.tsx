import type { DOMAttributes, ReactNode, RefObject } from "react";
import { CropMarks } from "./CropMarks";
import { Wordmark } from "./Wordmark";

type Props = {
  sheet: ReactNode;
  controls: ReactNode;
  hasProof: boolean;
  sheetRef?: RefObject<HTMLDivElement | null>;
  /** Drawn over the sheet (selection frame); never part of the poster SVG. */
  sheetOverlay?: ReactNode;
  /** View switch above the sheet, once a poster is on the table. */
  views?: { current: ProofView; onChange: (view: ProofView) => void; content: ReactNode };
  /** Pointer handlers for dragging poster blocks. */
  sheetHandlers?: Pick<
    DOMAttributes<HTMLDivElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
  >;
};

/** The app shell: a proof lying on a print-shop proofing table, controls to the side. */
export type ProofView = "proof" | "wall" | "replay";

const VIEWS: ProofView[] = ["proof", "wall", "replay"];
const VIEW_NAMES: Record<ProofView, string> = { proof: "Proof", wall: "Wall", replay: "Replay" };

export function ProofTable({
  sheet,
  controls,
  hasProof,
  sheetRef,
  sheetHandlers,
  sheetOverlay,
  views,
}: Props) {
  return (
    <div className="app">
      <header className="masthead">
        <Wordmark />
        <span className="label">Proof 01 · 12 × 16 in</span>
      </header>
      <main className="table">
        <section className={hasProof ? "proof proof--loaded" : "proof"} aria-label="Poster proof">
          <div className="proof__inner">
            {views && (
              <div
                className={views.current === "wall" ? "views views--wide" : "views"}
                role="tablist"
                aria-label="View"
              >
                {VIEWS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    className="views__tab"
                    aria-selected={views.current === v}
                    onClick={() => views.onChange(v)}
                  >
                    {VIEW_NAMES[v]}
                  </button>
                ))}
              </div>
            )}
            {views && views.current !== "proof" ? (
              views.content
            ) : (
              <div className="sheet-wrap">
                {hasProof && <CropMarks />}
                <div
                  ref={sheetRef}
                  className={hasProof ? "sheet" : "sheet sheet--empty"}
                  {...sheetHandlers}
                >
                  {sheet}
                </div>
                {hasProof && sheetOverlay}
              </div>
            )}
          </div>
        </section>
        <aside className="controls" aria-label="Poster controls">
          {controls}
        </aside>
      </main>
    </div>
  );
}

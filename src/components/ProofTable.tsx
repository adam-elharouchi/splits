import type { ReactNode, RefObject } from "react";
import { CropMarks } from "./CropMarks";

type Props = {
  sheet: ReactNode;
  controls: ReactNode;
  hasProof: boolean;
  sheetRef?: RefObject<HTMLDivElement | null>;
};

/** The app shell: a proof lying on a print-shop proofing table, controls to the side. */
export function ProofTable({ sheet, controls, hasProof, sheetRef }: Props) {
  return (
    <div className="app">
      <header className="masthead">
        <span className="masthead__name">Splits</span>
        <span className="label">Proof 01 · 12 × 16 in</span>
      </header>
      <main className="table">
        <section className="proof" aria-label="Poster proof">
          <div className="sheet-wrap">
            {hasProof && <CropMarks />}
            <div ref={sheetRef} className={hasProof ? "sheet" : "sheet sheet--empty"}>
              {sheet}
            </div>
          </div>
        </section>
        <aside className="controls" aria-label="Poster controls">
          {controls}
        </aside>
      </main>
    </div>
  );
}

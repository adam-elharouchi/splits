import { formatDate, formatDuration, formatSummary } from "../lib/format";
import { averagePace } from "../lib/splits";
import type { PosterProps } from "../posters/types";

type Props = { proof: PosterProps | null };

/** Press-sheet spec block: what is on the table right now. */
export function ProofSpec({ proof }: Props) {
  const pace = proof
    ? averagePace(proof.stats.distanceM, proof.stats.movingSec, proof.units)
    : null;
  const rows: [string, string][] = [
    ["Event", proof?.title ?? "—"],
    ["Date", proof?.stats.date ? formatDate(proof.stats.date) : "—"],
    ["Run", proof ? formatSummary(proof.stats.distanceM, proof.stats.movingSec, proof.units) : "—"],
    ["Avg pace", pace === null || !proof ? "—" : `${formatDuration(pace)} /${proof.units}`],
    ["Source", proof ? "Sample data · synthetic" : "—"],
  ];

  return (
    <section className="field">
      <h2 className="label">Proof</h2>
      <dl className="spec">
        {rows.map(([k, v]) => (
          <div key={k} className="spec__row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

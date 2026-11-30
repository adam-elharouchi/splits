import type { PlacesStatus, Source } from "../App";
import { formatDate, formatDistance, formatDuration, formatSummary } from "../lib/format";
import { averagePace, headlineDistance } from "../lib/splits";
import type { PosterProps } from "../posters/types";

type Props = {
  proof: PosterProps | null;
  source: Source | null;
  places: PlacesStatus;
  onClear: () => void;
};

function placesText(status: PlacesStatus, count: number): string {
  if (status === "loading") return "Looking up · OpenStreetMap";
  if (status === "failed") return "Unavailable · poster without labels";
  if (status === "done") return count ? `${count} from OpenStreetMap` : "None found";
  return "—";
}

/** Press-sheet spec block: what is on the table right now. */
export function ProofSpec({ proof, source, places, onClear }: Props) {
  const headline = proof ? headlineDistance(proof.stats) : 0;
  const pace = proof ? averagePace(headline, proof.stats.movingSec, proof.units) : null;
  const rows: [string, string][] = [
    ["Event", proof?.title.toUpperCase() ?? "—"],
    ["Date", proof?.stats.date ? formatDate(proof.stats.date) : "—"],
    ["Run", proof ? formatSummary(headline, proof.stats.movingSec, proof.units) : "—"],
    ["Avg pace", pace === null || !proof ? "—" : `${formatDuration(pace)} /${proof.units}`],
    ["Source", proof && source ? source.name : "—"],
    ["Places", proof ? placesText(places, proof.labels.length) : "—"],
  ];
  if (proof?.stats.officialM) {
    // Headline shows the official race distance; keep the watch's figure visible.
    rows.splice(3, 0, [
      "GPS",
      `${formatDistance(proof.stats.distanceM, proof.units, 2)} ${proof.units.toUpperCase()}`,
    ]);
  }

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
      {proof && !proof.stats.hasTime && (
        <p className="status" role="status">
          No timestamps — uniform line
        </p>
      )}
      {proof && (
        <button type="button" className="link-button link-button--quiet" onClick={onClear}>
          Clear table
        </button>
      )}
    </section>
  );
}

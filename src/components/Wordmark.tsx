/** SPL:TS — the colon reads like a stopwatch split. Screen readers hear "Splits". */
export function Wordmark() {
  return (
    <span className="wordmark" role="img" aria-label="Splits">
      SPL<span className="wordmark__colon">:</span>TS
    </span>
  );
}

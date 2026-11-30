type Props = {
  ready: boolean;
  busy: boolean;
  pngSupported: boolean;
  status: string;
  onPng: () => void;
  onSvg: () => void;
};

/** Export actions; pinned to the bottom edge on narrow screens. Status is a mono line, never a toast. */
export function ExportBar({ ready, busy, pngSupported, status, onPng, onSvg }: Props) {
  return (
    <div className="exportbar">
      <div className="exportbar__buttons">
        <button
          type="button"
          className="btn btn--primary"
          disabled={!ready || busy || !pngSupported}
          onClick={onPng}
        >
          Export PNG · 300 dpi
        </button>
        <button type="button" className="btn" disabled={!ready || busy} onClick={onSvg}>
          Export SVG
        </button>
      </div>
      <p className="status" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

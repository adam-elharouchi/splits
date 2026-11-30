type Props = {
  ready: boolean;
  status: string;
};

/** Export actions; pinned to the bottom edge on narrow screens. Status is a mono line, never a toast. */
export function ExportBar({ ready, status }: Props) {
  return (
    <div className="exportbar">
      <div className="exportbar__buttons">
        <button type="button" className="btn btn--primary" disabled={!ready}>
          Export PNG · 300 dpi
        </button>
        <button type="button" className="btn" disabled={!ready}>
          Export SVG
        </button>
      </div>
      <p className="status" role="status">
        {status}
      </p>
    </div>
  );
}

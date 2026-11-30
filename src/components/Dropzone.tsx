import { useId, useState, type ChangeEvent, type DragEvent } from "react";

type Props = {
  note: string | null;
  busy: boolean;
  onSample: () => void;
  onFile: (file: File) => void;
};

/** Empty state: a dashed 3:4 sheet waiting for a GPX file. */
export function Dropzone({ note, busy, onSample, onFile }: Props) {
  const [over, setOver] = useState(false);
  const inputId = useId();

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
    e.target.value = "";
  };

  return (
    <div
      className={over ? "dropzone dropzone--over" : "dropzone"}
      aria-busy={busy}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <p className="dropzone__slug">
        <span className="label label--ink">Drop GPX —</span>{" "}
        <button type="button" className="link-button" onClick={onSample} disabled={busy}>
          or try the Boston Marathon
        </button>
      </p>
      <p className="dropzone__pick">
        <label htmlFor={inputId} className="label file-label">
          Choose a file
        </label>
        <input
          id={inputId}
          className="file-input"
          type="file"
          accept=".gpx,application/gpx+xml,application/xml,text/xml"
          onChange={onPick}
          disabled={busy}
        />
      </p>
      {note && (
        <p className="status" role="status">
          {note}
        </p>
      )}
      <div className="dropzone__foot">
        <svg className="registration" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="6.5" />
          <path d="M12 0V24M0 12H24" />
        </svg>
        <span className="label">12 × 16 in · 300 dpi</span>
      </div>
    </div>
  );
}

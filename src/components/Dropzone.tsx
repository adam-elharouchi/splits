import { useState, type DragEvent } from "react";

type Props = {
  note: string | null;
  onSample: () => void;
  onFile: (file: File) => void;
};

/** Empty state: a dashed 3:4 sheet waiting for a GPX file. */
export function Dropzone({ note, onSample, onFile }: Props) {
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div
      className={over ? "dropzone dropzone--over" : "dropzone"}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <p className="dropzone__slug">
        <span className="label label--ink">Drop GPX —</span>{" "}
        <button type="button" className="link-button" onClick={onSample}>
          or try the Boston Marathon
        </button>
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
        <span className="label">Sheet 12 × 16 in · 3:4 · 300 dpi</span>
      </div>
    </div>
  );
}

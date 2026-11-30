import { useId } from "react";
import { sanitizeBib } from "../lib/format";

type Props = {
  value: string;
  onChange: (bib: string) => void;
};

/** Optional race bib number for the Bib poster. Digits only; never stored. */
export function BibField({ value, onChange }: Props) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        Bib no.
      </label>
      <input
        id={id}
        className="text-input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="Optional"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(sanitizeBib(e.target.value))}
      />
    </div>
  );
}

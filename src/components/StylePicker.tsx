import type { PosterStyleId } from "../posters/types";

const OPTIONS: { id: PosterStyleId; name: string; ready: boolean }[] = [
  { id: "bib", name: "Bib", ready: true },
  { id: "survey", name: "Survey", ready: false },
  { id: "swiss", name: "Swiss", ready: false },
];

type Props = {
  value: PosterStyleId;
  onChange: (style: PosterStyleId) => void;
};

export function StylePicker({ value, onChange }: Props) {
  return (
    <fieldset className="field">
      <legend className="label">Style</legend>
      <div className="segmented">
        {OPTIONS.map((o) => (
          <label
            key={o.id}
            className={[
              "segmented__option",
              o.id === value ? "is-active" : "",
              o.ready ? "" : "is-disabled",
            ].join(" ")}
          >
            <input
              type="radio"
              name="style"
              value={o.id}
              checked={o.id === value}
              disabled={!o.ready}
              onChange={() => onChange(o.id)}
            />
            <span className="segmented__name">{o.name}</span>
            {!o.ready && <span className="segmented__note">In press</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

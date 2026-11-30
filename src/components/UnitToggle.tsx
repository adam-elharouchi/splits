import type { Units } from "../lib/types";

const OPTIONS: { id: Units; name: string }[] = [
  { id: "mi", name: "Mi" },
  { id: "km", name: "Km" },
];

type Props = {
  value: Units;
  onChange: (units: Units) => void;
};

export function UnitToggle({ value, onChange }: Props) {
  return (
    <fieldset className="field">
      <legend className="label">Units</legend>
      <div className="segmented segmented--2">
        {OPTIONS.map((o) => (
          <label
            key={o.id}
            className={["segmented__option", o.id === value ? "is-active" : ""].join(" ")}
          >
            <input
              type="radio"
              name="units"
              value={o.id}
              checked={o.id === value}
              onChange={() => onChange(o.id)}
            />
            <span className="segmented__name">{o.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

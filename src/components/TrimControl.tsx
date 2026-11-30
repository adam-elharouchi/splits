import { useId } from "react";
import { METERS_PER_UNIT, type Units } from "../lib/types";

/** Slider range: 0–1 mi, or 0–1.6 km. */
const MAX_DISPLAY: Record<Units, number> = { mi: 1, km: 1.6 };
const STEP_DISPLAY: Record<Units, number> = { mi: 0.05, km: 0.1 };

export function trimMaxM(units: Units): number {
  return MAX_DISPLAY[units] * METERS_PER_UNIT[units];
}

type Props = {
  trimM: number;
  units: Units;
  onChange: (trimM: number) => void;
};

/** Privacy trim applied to both ends of the route before rendering, export and geocoding. */
export function TrimControl({ trimM, units, onChange }: Props) {
  const id = useId();
  const unit = METERS_PER_UNIT[units];
  const display = trimM / unit;
  const digits = units === "mi" ? 2 : 1;

  return (
    <div className="field field--grow">
      <div className="field__head">
        <label htmlFor={id} className="label">
          Trim start/end
        </label>
        <output htmlFor={id} className="field__value">
          {`${display.toFixed(digits)} ${units.toUpperCase()}`}
        </output>
      </div>
      <input
        id={id}
        className="range"
        type="range"
        min={0}
        max={MAX_DISPLAY[units]}
        step={STEP_DISPLAY[units]}
        value={Number(display.toFixed(digits))}
        onChange={(e) => onChange(Number(e.target.value) * unit)}
      />
    </div>
  );
}

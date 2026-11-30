import { useId } from "react";
import { elementGroups, PRESETS, type Design, type ElementId, type Palette } from "../lib/design";
import type { PosterStyleId } from "../lib/types";

type ColorKey = Exclude<keyof Palette, "muted">;

const COLOR_KEYS: ColorKey[] = ["paper", "ink", "accent", "route"];

const COLOR_LABELS: Record<PosterStyleId, Record<ColorKey, string>> = {
  bib: { paper: "Paper", ink: "Ink", accent: "Band + markers", route: "Route" },
  survey: { paper: "Paper", ink: "Text", accent: "Contour", route: "Route" },
  swiss: { paper: "Paper", ink: "Ink", accent: "Accent", route: "Route" },
};

type Props = {
  style: PosterStyleId;
  design: Design;
  onPreset: (presetId: string) => void;
  onColor: (key: ColorKey, value: string) => void;
  onToggle: (id: ElementId, on: boolean) => void;
  onResetLayout: () => void;
  onResetDesign: () => void;
};

/** Palette, visible elements and layout resets for the current style. Saved on this device only. */
export function DesignPanel({
  style,
  design,
  onPreset,
  onColor,
  onToggle,
  onResetLayout,
  onResetDesign,
}: Props) {
  const id = useId();
  const moved = Object.values(design.offsets).some((o) => o.dx || o.dy);

  return (
    <details className="design" open>
      <summary className="design__summary">
        <span className="label label--ink">Design</span>
        <span className="label">Saved on this device</span>
      </summary>

      <fieldset className="field">
        <legend className="label">Palette</legend>
        <div className="swatches">
          {PRESETS[style].map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === design.presetId ? "swatch is-active" : "swatch"}
              aria-pressed={p.id === design.presetId}
              onClick={() => onPreset(p.id)}
            >
              <span className="swatch__chips" aria-hidden="true">
                <span style={{ background: p.palette.paper }} />
                <span style={{ background: p.palette.ink }} />
                <span style={{ background: p.palette.accent }} />
              </span>
              <span className="swatch__name">{p.name}</span>
            </button>
          ))}
        </div>
        <div className="pickers">
          {COLOR_KEYS.map((key) => (
            <label key={key} className="picker" htmlFor={`${id}-${key}`}>
              <input
                id={`${id}-${key}`}
                className="picker__input"
                type="color"
                value={design.palette[key].toLowerCase()}
                onChange={(e) => onColor(key, e.target.value.toUpperCase())}
              />
              <span className="picker__text">
                <span className="label">{COLOR_LABELS[style][key]}</span>
                <span className="picker__value">{design.palette[key]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {elementGroups(style).map((group) => (
        <fieldset key={group.name} className="field">
          <legend className="label">{`Show · ${group.name}`}</legend>
          <div className="checks">
            {group.items.map((item) => (
              <label key={item.id} className="check">
                <input
                  type="checkbox"
                  checked={design.show[item.id]}
                  onChange={(e) => onToggle(item.id, e.target.checked)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="field">
        <span className="label">Layout</span>
        <p className="status">Drag blocks on the proof to move them. They snap to the grid.</p>
        <div className="design__resets">
          <button
            type="button"
            className="link-button link-button--quiet"
            onClick={onResetLayout}
            disabled={!moved}
          >
            Reset layout
          </button>
          <button type="button" className="link-button link-button--quiet" onClick={onResetDesign}>
            Reset design
          </button>
        </div>
      </div>
    </details>
  );
}

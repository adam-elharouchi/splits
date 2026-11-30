import { useState, type ReactNode } from "react";

/** All sizes keep the poster's 3:4 shape. Inches. */
const SIZES = [
  { w: 12, h: 16 },
  { w: 18, h: 24 },
  { w: 24, h: 32 },
  { w: 30, h: 40 },
] as const;

const WALLS = [
  { id: "warm", name: "Warm white" },
  { id: "sage", name: "Sage" },
  { id: "charcoal", name: "Charcoal" },
] as const;

const FRAMES = [
  { id: "black", name: "Black" },
  { id: "white", name: "White" },
  { id: "oak", name: "Oak" },
  { id: "none", name: "No frame" },
] as const;

/* The scene: a 12 × 9 ft wall with an 84 in sofa for scale. */
const WALL_W = 144;
const WALL_H = 108;
const SOFA_W = 84;
const SOFA_H = 34;
const EYE_LEVEL = 57; // gallery hanging height, center of the art
const GAP_ABOVE_SOFA = 9;
const FRAME_IN = 1.25;
const PNG_PX = 3600;

type Props = { children: ReactNode };

/** The poster hung on a wall at real print sizes, with a sofa for scale. */
export function WallPreview({ children }: Props) {
  const [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[1]);
  const [wall, setWall] = useState<(typeof WALLS)[number]["id"]>("warm");
  const [frame, setFrame] = useState<(typeof FRAMES)[number]["id"]>("black");

  const f = frame === "none" ? 0 : FRAME_IN;
  const outerW = size.w + 2 * f;
  const outerH = size.h + 2 * f;
  const center = Math.max(EYE_LEVEL, SOFA_H + GAP_ABOVE_SOFA + outerH / 2);
  const top = WALL_H - center - outerH / 2;
  const dpi = Math.round(PNG_PX / size.w);

  return (
    <div className="wallview">
      <div
        className={`wall wall--${wall}`}
        role="img"
        aria-label={`Poster at ${size.w} by ${size.h} inches on a wall above an 84 inch sofa`}
      >
        <div
          className={`wall__frame wall__frame--${frame}`}
          style={{
            width: `${(outerW / WALL_W) * 100}%`,
            left: `${((WALL_W - outerW) / 2 / WALL_W) * 100}%`,
            top: `${(top / WALL_H) * 100}%`,
            padding: `${(f / WALL_W) * 100}%`,
          }}
        >
          <div className="wall__art">{children}</div>
        </div>
        <svg
          className="wall__sofa"
          viewBox={`0 0 ${SOFA_W} ${SOFA_H}`}
          style={{
            width: `${(SOFA_W / WALL_W) * 100}%`,
            left: `${((WALL_W - SOFA_W) / 2 / WALL_W) * 100}%`,
          }}
          aria-hidden="true"
        >
          <rect className="sofa" x="0" y="8" width="84" height="22" />
          <rect className="sofa-shade" x="0" y="16" width="7" height="14" />
          <rect className="sofa-shade" x="77" y="16" width="7" height="14" />
          <rect className="sofa-shade" x="7" y="20" width="70" height="3" />
          <rect className="sofa-shade" x="4" y="30" width="2" height="4" />
          <rect className="sofa-shade" x="78" y="30" width="2" height="4" />
        </svg>
        <div className="wall__floor" />
      </div>

      <p className="status">
        {`Wall 12 ft · sofa 84 in · poster ${size.w} × ${size.h} in · PNG prints at ${dpi} dpi`}
        {dpi < 150 ? " — may look soft; use the SVG for this size" : ""}
      </p>

      <div className="wallview__controls">
        <fieldset className="field">
          <legend className="label">Print size</legend>
          <div className="segmented segmented--4">
            {SIZES.map((s) => (
              <label
                key={s.w}
                className={["segmented__option", s === size ? "is-active" : ""].join(" ")}
              >
                <input
                  type="radio"
                  name="wall-size"
                  checked={s === size}
                  onChange={() => setSize(s)}
                />
                <span className="segmented__name">{`${s.w}×${s.h}`}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend className="label">Wall</legend>
          <div className="segmented segmented--3">
            {WALLS.map((w) => (
              <label
                key={w.id}
                className={["segmented__option", w.id === wall ? "is-active" : ""].join(" ")}
              >
                <input
                  type="radio"
                  name="wall-color"
                  checked={w.id === wall}
                  onChange={() => setWall(w.id)}
                />
                <span className="segmented__note">{w.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend className="label">Frame</legend>
          <div className="segmented segmented--4">
            {FRAMES.map((fr) => (
              <label
                key={fr.id}
                className={["segmented__option", fr.id === frame ? "is-active" : ""].join(" ")}
              >
                <input
                  type="radio"
                  name="wall-frame"
                  checked={fr.id === frame}
                  onChange={() => setFrame(fr.id)}
                />
                <span className="segmented__note">{fr.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}

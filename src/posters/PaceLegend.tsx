const MONO = "IBM Plex Mono";

type Props = {
  x: number;
  y: number; // text baseline
  widths: readonly number[];
  stroke: string;
  text: string;
  /** Hidden when the file has no timestamps (the line is uniform then). */
  show?: boolean;
};

/** Footer key: "LINE WEIGHT = PACE  FAST ▬▬▬▬▬ SLOW", one sample stroke per quintile width. */
export function PaceLegend({ x, y, widths, stroke, text, show = true }: Props) {
  if (!show) return null;
  const label = "LINE WEIGHT = PACE";
  const charW = 11 * 0.6 + 1;
  const fastX = x + label.length * charW + 14;
  const firstSample = fastX + 4 * charW + 8;
  const LEN = 22;
  const GAP = 8;
  // each sample's round caps reach w/2 past its ends, so step by length + width + gap
  const starts = widths.map(
    (w, i) =>
      firstSample + w / 2 + widths.slice(0, i).reduce((sum, prev) => sum + LEN + prev + GAP, 0),
  );
  const samples = widths.map((w, i) => ({ x1: starts[i] ?? 0, x2: (starts[i] ?? 0) + LEN, w }));
  const last = samples[samples.length - 1];
  const slowX = last ? last.x2 + last.w / 2 + 8 : firstSample;
  return (
    <g fontFamily={MONO} fontSize={11} letterSpacing={1} fill={text}>
      <text x={x} y={y}>
        {label}
      </text>
      <text x={fastX} y={y}>
        FAST
      </text>
      <g stroke={stroke} strokeLinecap="round">
        {samples.map((s) => (
          <line key={s.w} x1={s.x1} y1={y - 4} x2={s.x2} y2={y - 4} strokeWidth={s.w} />
        ))}
      </g>
      <text x={slowX} y={y}>
        SLOW
      </text>
    </g>
  );
}

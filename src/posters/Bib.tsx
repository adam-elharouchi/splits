import { formatDate, formatDistance, formatDuration, formatSummary } from "../lib/format";
import { boxAround, layoutLabels, layoutMarkers } from "../lib/geo/labels";
import { fitProjection } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import { markerSize } from "../lib/scale";
import { averagePace, headlineDistance, isPartial, slowestSplit } from "../lib/splits";
import type { PosterProps } from "./types";

/* Poster palette — a paper race bib. */
const PAPER = "#F4F1EA";
const INK = "#111111";
const RED = "#E2231A";
const HOLE = "#D8D2C5";
const FADED = "#77736B";

const NUMERAL = "Anton";
const MONO = "IBM Plex Mono";

const W = 1200;
const H = 1600;
const M = 80; // minimum margin
const LEFT = 120;
const RIGHT = W - 120;

const BAND = { y: 170, h: 120 };
const MAP = { x: 160, y: 790, width: 880, height: 410 };
const PERF_Y = 1262;
const STRIP = { y: 1300, rowH: 46, cols: 9 };
const STROKE = { min: 3, max: 14 };
const MARKER = { base: 14, max: 38 };

const PINS: [number, number][] = [
  [LEFT, 115],
  [RIGHT, 115],
  [LEFT, 1215],
  [RIGHT, 1215],
];

export function Bib({
  points,
  paceNorm,
  splits,
  markers,
  stats,
  units,
  title,
  bib,
  labels,
}: PosterProps) {
  const project = fitProjection(points, MAP);
  const xy = points.map(project);
  const runs = strokeRuns(xy, paceNorm, STROKE);
  const marks = layoutMarkers(
    xy,
    markers,
    project,
    (g) => markerSize(g, units, MARKER.base, MARKER.max),
    12,
  );
  const places = layoutLabels(
    xy,
    labels.map((l) => ({ name: l.name.toUpperCase(), at: project(l) })),
    {
      fontSize: 15,
      charWidth: 0.74,
      offsets: [26, 42],
      frame: { x: 140, y: 740, w: 920, h: 470 },
      taken: marks.flatMap((m) => [m.box, boxAround(m.dot, 7)]),
    },
  );

  const headline = headlineDistance(stats);
  const distance = formatDistance(headline, units);
  const unitWord = units === "mi" ? "MILES" : "KILOMETERS";
  const summary = formatSummary(headline, stats.movingSec, units);
  const date = stats.date ? formatDate(stats.date) : "";
  const avgPace = averagePace(headline, stats.movingSec, units);
  // A real bib number takes the giant numeral; the distance moves into the band.
  const numeral = bib || distance;
  const numeralSize = Math.min(390, 920 / (numeral.length * 0.47));
  const bandRight = bib ? `${distance} ${units.toUpperCase()} · ${date}` : date;
  const avg = avgPace === null ? "" : `AVG ${formatDuration(avgPace)} /${units.toUpperCase()}`;
  const slowest = slowestSplit(splits, units);
  const colW = (RIGHT - LEFT) / STRIP.cols;

  const ariaLabel = [title, summary, date].filter(Boolean).join(", ");

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Race bib poster${bib ? ` ${bib}` : ""}: ${ariaLabel}`}
    >
      <rect x={0} y={0} width={W} height={H} fill={PAPER} />

      {/* pin holes */}
      {PINS.map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <circle cx={cx} cy={cy} r={17} fill="none" stroke={INK} strokeWidth={1.2} />
          <circle cx={cx} cy={cy} r={8} fill={HOLE} />
        </g>
      ))}

      {/* race band */}
      <rect x={M} y={BAND.y} width={W - 2 * M} height={BAND.h} fill={RED} />
      <text
        x={LEFT}
        y={BAND.y + 72}
        fontFamily={MONO}
        fontWeight={500}
        fontSize={34}
        letterSpacing={5}
        fill={PAPER}
      >
        {title.toUpperCase()}
      </text>
      <text
        x={RIGHT}
        y={BAND.y + 72}
        textAnchor="end"
        fontFamily={MONO}
        fontSize={22}
        letterSpacing={3}
        fill={PAPER}
      >
        {bandRight}
      </text>

      {/* bib number: the runner's bib when given, else the total distance */}
      <text
        x={W / 2}
        y={655}
        textAnchor="middle"
        fontFamily={NUMERAL}
        fontSize={numeralSize}
        fill={INK}
      >
        {numeral}
      </text>
      <text
        x={W / 2}
        y={712}
        textAnchor="middle"
        fontFamily={MONO}
        fontSize={22}
        letterSpacing={9}
        fill={INK}
      >
        {bib ? "" : unitWord}
      </text>

      {/* route — stroke width tracks pace */}
      <g fill="none" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        {runs.map((r) => (
          <path key={r.from} d={r.d} strokeWidth={r.width} />
        ))}
      </g>

      {/* split markers — size tracks elevation gain */}
      {marks.map((m) => {
        const [x, y] = m.dot;
        const [tx, ty] = m.text;
        const size = m.size;
        return (
          <g key={m.index}>
            <circle cx={x} cy={y} r={4.5} fill={RED} />
            <text
              x={tx}
              y={ty}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily={MONO}
              fontWeight={500}
              fontSize={size}
              fill={RED}
            >
              {m.index}
            </text>
          </g>
        );
      })}

      {/* places along the route (OpenStreetMap) */}
      {places.map((p) => (
        <text
          key={`${p.name}-${p.x}`}
          x={p.x}
          y={p.y}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily={MONO}
          fontWeight={500}
          fontSize={15}
          letterSpacing={2}
          fill={INK}
        >
          {p.name}
        </text>
      ))}

      {/* perforated tear-off line */}
      <line
        x1={M}
        y1={PERF_Y}
        x2={W - M}
        y2={PERF_Y}
        stroke={INK}
        strokeWidth={2}
        strokeDasharray="2 9"
        strokeLinecap="round"
      />
      <path d={`M${M} ${PERF_Y - 9} l9 9 l-9 9 Z`} fill={INK} />
      <path d={`M${W - M} ${PERF_Y - 9} l-9 9 l9 9 Z`} fill={INK} />

      {/* splits strip */}
      <text
        x={LEFT}
        y={STRIP.y + 6}
        fontFamily={MONO}
        fontWeight={500}
        fontSize={15}
        letterSpacing={3}
        fill={INK}
      >
        {`SPLITS · ${units.toUpperCase()}`}
      </text>
      <text
        x={RIGHT}
        y={STRIP.y + 6}
        textAnchor="end"
        fontFamily={MONO}
        fontWeight={500}
        fontSize={15}
        letterSpacing={2}
        fill={INK}
      >
        {[summary, avg].filter(Boolean).join(" · ")}
      </text>
      {splits.map((s, i) => {
        const col = i % STRIP.cols;
        const row = Math.floor(i / STRIP.cols);
        const x = LEFT + col * colW;
        const y = STRIP.y + 44 + row * STRIP.rowH;
        const label = isPartial(s, units) ? "FIN" : String(s.index).padStart(2, "0");
        const color = s.index === slowest ? RED : INK;
        return (
          <g key={s.index}>
            <text x={x} y={y} fontFamily={MONO} fontSize={14} letterSpacing={1} fill={FADED}>
              {label}
            </text>
            <text x={x + 40} y={y} fontFamily={MONO} fontSize={18} fill={color}>
              {s.seconds === null ? "—" : formatDuration(s.seconds)}
            </text>
          </g>
        );
      })}

      {/* footer */}
      <text x={LEFT} y={H - M} fontFamily={MONO} fontSize={12} letterSpacing={1} fill={FADED}>
        © OpenStreetMap contributors
      </text>
      <text
        x={RIGHT}
        y={H - M}
        textAnchor="end"
        fontFamily={MONO}
        fontSize={12}
        letterSpacing={1}
        fill={FADED}
      >
        SPLITS · 12 × 16 IN
      </text>
    </svg>
  );
}

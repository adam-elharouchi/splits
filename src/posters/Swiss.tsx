import { formatDate, formatDistance, formatDuration } from "../lib/format";
import { boxAround, layoutLabels, layoutMarkers } from "../lib/geo/labels";
import { fitProjection } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import { markerSize } from "../lib/scale";
import { averagePace, headlineDistance, isPartial, slowestSplit } from "../lib/splits";
import { METERS_PER_UNIT } from "../lib/types";
import type { PosterProps } from "./types";

/* Poster palette — International Typographic Style. */
const PAPER = "#F5F5F0";
const BLACK = "#0A0A0A";
const RED = "#E3000F";
const GREY = "#8A8A85";

const GROTESK = "Schibsted Grotesk";
const MONO = "IBM Plex Mono";

const W = 1200;
const H = 1600;
const M = 80;

/* 12-column grid, 20-unit gutters, flush left. Nothing is centered. */
const COLS = 12;
const GUTTER = 20;
const COL_W = (W - 2 * M - (COLS - 1) * GUTTER) / COLS;
const col = (i: number): number => M + i * (COL_W + GUTTER);
const span = (n: number): number => n * COL_W + (n - 1) * GUTTER;

const MAP = { x: col(3), y: 680, width: span(9), height: 520 };
const LIST = { x: col(0), y: 700, height: 500 };
const STROKE = { min: 2, max: 18 };
const MARKER = { base: 12, max: 34 };

export function Swiss({
  points,
  offsetM,
  paceNorm,
  splits,
  markers,
  stats,
  units,
  title,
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
    labels.map((l) => ({ name: l.name, at: project(l) })),
    {
      fontSize: 17,
      charWidth: 0.5,
      offsets: [26, 42],
      frame: { x: col(3), y: 620, w: span(9), h: 620 },
      taken: marks.flatMap((m) => [m.box, boxAround(m.dot, 7)]),
    },
  );

  // the slowest complete split, overprinted in red on the same widths
  const unitM = METERS_PER_UNIT[units];
  const slowest = slowestSplit(splits, units);
  const redIdx: number[] = [];
  if (slowest !== null) {
    const from = (slowest - 1) * unitM - offsetM;
    const to = slowest * unitM - offsetM;
    points.forEach((p, i) => {
      if (p.dist >= from && p.dist <= to) redIdx.push(i);
    });
  }
  const redRuns = strokeRuns(
    redIdx.map((i) => xy[i] ?? [0, 0]),
    paceNorm ? redIdx.map((i) => paceNorm[i] ?? 0.5) : null,
    STROKE,
  );

  const headline = headlineDistance(stats);
  const distance = formatDistance(headline, units);
  const pace = averagePace(headline, stats.movingSec, units);
  const date = stats.date ? formatDate(stats.date) : "";
  const numeralSize = Math.min(480, 1100 / (distance.length * 0.56));

  // splits list: one column, or two when long (km marathons)
  const twoCols = splits.length > 26;
  const perCol = twoCols ? Math.ceil(splits.length / 2) : splits.length;
  const rowH = Math.min(19, LIST.height / perCol);
  const listFont = Math.min(15, rowH * 0.78);
  const listColW = span(3) / (twoCols ? 2 : 1);

  const facts: [string, string][] = [
    ["Distance", `${distance} ${units}`],
    ["Moving time", stats.movingSec === null ? "—" : formatDuration(stats.movingSec)],
    ["Avg pace", pace === null ? "—" : `${formatDuration(pace)}/${units}`],
  ];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Swiss poster: ${[title, `${distance} ${units}`, date].filter(Boolean).join(", ")}`}
    >
      <rect x={0} y={0} width={W} height={H} fill={PAPER} />

      {/* masthead row */}
      <text x={col(0)} y={128} fontFamily={GROTESK} fontWeight={700} fontSize={30} fill={BLACK}>
        {title}
      </text>
      <text x={col(8)} y={128} fontFamily={MONO} fontSize={13} letterSpacing={1.5} fill={BLACK}>
        {date}
      </text>

      {/* distance, enormous and flush left */}
      <text
        x={col(0) - numeralSize * 0.04}
        y={160 + numeralSize * 0.72}
        fontFamily={GROTESK}
        fontWeight={700}
        fontSize={numeralSize}
        letterSpacing={-numeralSize * 0.045}
        fill={BLACK}
      >
        {distance}
      </text>
      <text
        x={col(0)}
        y={160 + numeralSize * 0.72 + 44}
        fontFamily={MONO}
        fontSize={14}
        letterSpacing={2}
        fill={BLACK}
      >
        {units === "mi" ? "MILES" : "KILOMETERS"}
      </text>

      {/* splits list */}
      <text
        x={LIST.x}
        y={LIST.y - 20}
        fontFamily={MONO}
        fontSize={12}
        letterSpacing={2}
        fill={BLACK}
      >
        {`SPLITS / ${units.toUpperCase()}`}
      </text>
      {splits.map((s, i) => {
        const c = twoCols ? Math.floor(i / perCol) : 0;
        const r = twoCols ? i % perCol : i;
        const x = LIST.x + c * listColW;
        const y = LIST.y + r * rowH + rowH * 0.8;
        const label = isPartial(s, units) ? "FIN" : String(s.index).padStart(2, "0");
        const color = s.index === slowest ? RED : BLACK;
        return (
          <g key={s.index} fontFamily={MONO} fontSize={listFont}>
            <text x={x} y={y} fill={s.index === slowest ? RED : GREY}>
              {label}
            </text>
            <text x={x + listFont * 2.6} y={y} fill={color}>
              {s.seconds === null ? "—" : formatDuration(s.seconds)}
            </text>
          </g>
        );
      })}

      {/* route in black, slowest split overprinted in red */}
      <g fill="none" stroke={BLACK} strokeLinecap="round" strokeLinejoin="round">
        {runs.map((r) => (
          <path key={r.from} d={r.d} strokeWidth={r.width} />
        ))}
      </g>
      <g fill="none" stroke={RED} strokeLinecap="round" strokeLinejoin="round">
        {redRuns.map((r) => (
          <path key={r.from} d={r.d} strokeWidth={r.width} />
        ))}
      </g>

      {/* split markers — size tracks climb */}
      {marks.map((m) => {
        const [tx, ty] = m.text;
        const size = m.size;
        return (
          <text
            key={m.index}
            x={tx}
            y={ty}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={GROTESK}
            fontWeight={700}
            fontSize={size}
            fill={m.index === slowest ? RED : BLACK}
          >
            {m.index}
          </text>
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
          fontFamily={GROTESK}
          fontSize={17}
          fill={BLACK}
        >
          {p.name}
        </text>
      ))}

      {/* facts row */}
      <line x1={col(0)} y1={1262} x2={col(11) + COL_W} y2={1262} stroke={BLACK} strokeWidth={3} />
      {facts.map(([k, v], i) => (
        <g key={k}>
          <text
            x={col(i * 4)}
            y={1300}
            fontFamily={MONO}
            fontSize={12}
            letterSpacing={2}
            fill={BLACK}
          >
            {k.toUpperCase()}
          </text>
          <text
            x={col(i * 4) - 2}
            y={1372}
            fontFamily={GROTESK}
            fontWeight={700}
            fontSize={58}
            letterSpacing={-2}
            fill={BLACK}
          >
            {v}
          </text>
        </g>
      ))}

      {/* footer */}
      <text x={col(0)} y={H - M} fontFamily={MONO} fontSize={11} letterSpacing={1} fill={BLACK}>
        © OpenStreetMap contributors
      </text>
      <text x={col(8)} y={H - M} fontFamily={MONO} fontSize={11} letterSpacing={1} fill={BLACK}>
        {slowest !== null ? `RED · SLOWEST ${units.toUpperCase()} (${slowest})` : "SPLITS"}
      </text>
    </svg>
  );
}

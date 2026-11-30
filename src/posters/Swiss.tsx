import { blockTransform } from "../lib/design";
import { formatDate, formatDistance, formatDuration } from "../lib/format";
import { boxAround, layoutLabels, layoutMarkers } from "../lib/geo/labels";
import { fitProjection } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import { markerSize } from "../lib/scale";
import { headlineDistance, isPartial, slowestSplit } from "../lib/splits";
import { ariaSummary, statEntries } from "../lib/stats";
import { METERS_PER_UNIT } from "../lib/types";
import { PaceLegend } from "./PaceLegend";
import type { PosterProps } from "./types";

/* International Typographic Style. Colors come from the design palette. */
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
const FACTS_Y = 1262;
/** Line weight by pace quintile, fastest → slowest (viewBox units). */
export const STROKE = [2, 4, 6, 9, 12] as const;
const MARKER = { base: 12, max: 34 };

export function Swiss(props: PosterProps) {
  const { points, offsetM, paceNorm, splits, markers, stats, units, title, labels, design } = props;
  const { palette: c, show } = design;

  const project = fitProjection(points, MAP);
  const xy = points.map(project);
  const runs = strokeRuns(xy, paceNorm, STROKE);
  const marks = show.markers
    ? layoutMarkers(xy, markers, project, (g) => markerSize(g, units, MARKER.base, MARKER.max), {
        runs,
      })
    : [];
  const places = show.labels
    ? layoutLabels(
        xy,
        labels.map((l) => ({ name: l.name, at: project(l) })),
        {
          fontSize: 17,
          charWidth: 0.5,
          offsets: [26, 42],
          frame: { x: col(3), y: 620, w: span(9), h: 620 },
          taken: marks.flatMap((m) =>
            m.hidden ? [boxAround(m.dot, 7)] : [m.box, boxAround(m.dot, 7)],
          ),
        },
      )
    : [];

  // the slowest complete split, overprinted in the accent on the same widths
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

  const distance = formatDistance(headlineDistance(stats), units);
  const date = stats.date ? formatDate(stats.date) : "";
  const numeralSize = Math.min(480, 1100 / (distance.length * 0.56));

  // splits list: one column, or two when long (km marathons)
  const twoCols = splits.length > 26;
  const perCol = twoCols ? Math.ceil(splits.length / 2) : splits.length;
  const rowH = Math.min(19, LIST.height / perCol);
  const listFont = Math.min(15, rowH * 0.78);
  const listColW = span(3) / (twoCols ? 2 : 1);

  // facts: 3 per row on the 4-column module; value size shrinks as rows are added
  const entries = statEntries({ stats, splits, units }, show);
  const factRows = Math.max(1, Math.ceil(entries.length / 3));
  const longest = Math.max(1, ...entries.map((e) => e.value.length));
  const factSize = Math.min(factRows === 1 ? 58 : factRows === 2 ? 44 : 32, 330 / (longest * 0.55));
  const factRowH = (1500 - FACTS_Y - 20) / factRows;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Swiss poster: ${ariaSummary(props)}`}
    >
      <rect x={0} y={0} width={W} height={H} fill={c.paper} />

      {/* masthead row */}
      <g data-block="masthead" transform={blockTransform(design, "masthead")}>
        {show.title && (
          <text x={col(0)} y={128} fontFamily={GROTESK} fontWeight={700} fontSize={30} fill={c.ink}>
            {title}
          </text>
        )}
        {show.date && (
          <text x={col(8)} y={128} fontFamily={MONO} fontSize={13} letterSpacing={1.5} fill={c.ink}>
            {date}
          </text>
        )}
      </g>

      {/* distance, enormous and flush left */}
      <g data-block="numeral" transform={blockTransform(design, "numeral")}>
        <text
          x={col(0) - numeralSize * 0.04}
          y={160 + numeralSize * 0.72}
          fontFamily={GROTESK}
          fontWeight={700}
          fontSize={numeralSize}
          letterSpacing={-numeralSize * 0.045}
          fill={c.ink}
        >
          {distance}
        </text>
        <text
          x={col(0)}
          y={160 + numeralSize * 0.72 + 44}
          fontFamily={MONO}
          fontSize={14}
          letterSpacing={2}
          fill={c.ink}
        >
          {units === "mi" ? "MILES" : "KILOMETERS"}
        </text>
      </g>

      {/* splits list */}
      {show.splits && (
        <g data-block="splits" transform={blockTransform(design, "splits")}>
          <text
            x={LIST.x}
            y={LIST.y - 20}
            fontFamily={MONO}
            fontSize={12}
            letterSpacing={2}
            fill={c.ink}
          >
            {`SPLITS / ${units.toUpperCase()}`}
          </text>
          {splits.map((s, i) => {
            const column = twoCols ? Math.floor(i / perCol) : 0;
            const r = twoCols ? i % perCol : i;
            const x = LIST.x + column * listColW;
            const y = LIST.y + r * rowH + rowH * 0.8;
            const label = isPartial(s, units) ? "FIN" : String(s.index).padStart(2, "0");
            const isSlow = s.index === slowest;
            return (
              <g key={s.index} fontFamily={MONO} fontSize={listFont}>
                <text x={x} y={y} fill={isSlow ? c.accent : c.muted}>
                  {label}
                </text>
                <text x={x + listFont * 2.6} y={y} fill={isSlow ? c.accent : c.ink}>
                  {s.seconds === null ? "—" : formatDuration(s.seconds)}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* route in ink, slowest split overprinted in the accent */}
      <g data-block="map" transform={blockTransform(design, "map")}>
        <g fill="none" stroke={c.route} strokeLinecap="round" strokeLinejoin="round">
          {runs.map((r) => (
            <path key={r.from} d={r.d} strokeWidth={r.width} />
          ))}
        </g>
        <g fill="none" stroke={c.accent} strokeLinecap="round" strokeLinejoin="round">
          {redRuns.map((r) => (
            <path key={r.from} d={r.d} strokeWidth={r.width} />
          ))}
        </g>
        {marks
          .filter((m) => !m.hidden)
          .map((m) => (
            <text
              key={m.index}
              x={m.text[0]}
              y={m.text[1]}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily={GROTESK}
              fontWeight={700}
              fontSize={m.size}
              fill={m.index === slowest ? c.accent : c.ink}
            >
              {m.index}
            </text>
          ))}
        {places.map((p) => (
          <text
            key={`${p.name}-${p.x}`}
            x={p.x}
            y={p.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={GROTESK}
            fontSize={17}
            fill={c.ink}
          >
            {p.name}
          </text>
        ))}
      </g>

      {/* facts */}
      {entries.length > 0 && (
        <g data-block="facts" transform={blockTransform(design, "facts")}>
          <line
            x1={col(0)}
            y1={FACTS_Y}
            x2={col(11) + COL_W}
            y2={FACTS_Y}
            stroke={c.ink}
            strokeWidth={3}
          />
          {entries.map((e, i) => {
            const x = col((i % 3) * 4);
            const y = FACTS_Y + 38 + Math.floor(i / 3) * factRowH;
            return (
              <g key={e.id}>
                <text x={x} y={y} fontFamily={MONO} fontSize={12} letterSpacing={2} fill={c.ink}>
                  {e.label.toUpperCase()}
                </text>
                <text
                  x={x - 2}
                  y={y + factSize + 10}
                  fontFamily={GROTESK}
                  fontWeight={700}
                  fontSize={factSize}
                  letterSpacing={-factSize / 30}
                  fill={c.ink}
                >
                  {e.value}
                </text>
              </g>
            );
          })}
        </g>
      )}

      <PaceLegend
        x={col(3)}
        y={H - M}
        widths={STROKE}
        stroke={c.route}
        text={c.ink}
        show={paceNorm !== null}
      />

      {/* footer — attribution always prints (ODbL) */}
      <text x={col(0)} y={H - M} fontFamily={MONO} fontSize={11} letterSpacing={1} fill={c.ink}>
        © OpenStreetMap contributors
      </text>
      {slowest !== null && (
        <text
          x={col(8)}
          y={H - M}
          fontFamily={MONO}
          fontSize={11}
          letterSpacing={1}
          fill={c.accent}
        >
          {`SLOWEST ${units.toUpperCase()} ${slowest}`}
        </text>
      )}
    </svg>
  );
}

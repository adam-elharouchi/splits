import { blockTransform, mix } from "../lib/design";
import { formatDate, formatDistance, formatDuration } from "../lib/format";
import { boxAround, layoutLabels, layoutMarkers } from "../lib/geo/labels";
import { fitProjection } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import { markerSize } from "../lib/scale";
import { headlineDistance, isPartial, slowestSplit } from "../lib/splits";
import { ariaSummary, statEntries } from "../lib/stats";
import { PaceLegend } from "./PaceLegend";
import type { PosterProps } from "./types";

/* A paper race bib. Colors come from the design palette. */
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
const STRIP_TOP = 1294;
const STRIP_BOTTOM = 1490;
/** Line weight by pace quintile, fastest → slowest (viewBox units). */
export const STROKE = [3, 5, 8, 11, 15] as const;
const MARKER = { base: 14, max: 38 };

const PINS: [number, number][] = [
  [LEFT, 115],
  [RIGHT, 115],
  [LEFT, 1215],
  [RIGHT, 1215],
];

export function Bib(props: PosterProps) {
  const { points, paceNorm, splits, markers, stats, units, title, bib, labels, design } = props;
  const { palette: c, show } = design;
  const hole = mix(c.paper, c.ink, 0.14);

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
        labels.map((l) => ({ name: l.name.toUpperCase(), at: project(l) })),
        {
          fontSize: 15,
          charWidth: 0.74,
          offsets: [26, 42],
          frame: { x: 140, y: 740, w: 920, h: 470 },
          taken: marks.flatMap((m) =>
            m.hidden ? [boxAround(m.dot, 7)] : [m.box, boxAround(m.dot, 7)],
          ),
        },
      )
    : [];

  const U = units.toUpperCase();
  const distance = formatDistance(headlineDistance(stats), units);
  const date = stats.date ? formatDate(stats.date) : "";
  const showBib = show.bib && Boolean(bib);
  // A real bib number takes the giant numeral; the distance moves into the band.
  const numeral = showBib && bib ? bib : distance;
  const numeralSize = Math.min(390, 920 / (numeral.length * 0.47));
  const bandRight = [showBib ? `${distance} ${U}` : "", show.date ? date : ""]
    .filter(Boolean)
    .join(" · ");
  const slowest = slowestSplit(splits, units);
  const entries = statEntries({ stats, splits, units }, show);

  // tear-off strip: stats row(s) first, then the splits grid in whatever room is left
  const statCols = Math.min(4, Math.max(1, entries.length));
  const statRows = Math.ceil(entries.length / statCols);
  const statRowH = 46;
  const statColW = (RIGHT - LEFT) / statCols;
  const splitsTop = STRIP_TOP + statRows * statRowH + (entries.length ? 12 : 0);
  const cols = splits.length > 27 ? 11 : 9;
  const rows = Math.ceil(splits.length / cols);
  const rowH = Math.min(40, (STRIP_BOTTOM - splitsTop - 22) / Math.max(1, rows));
  const splitFont = Math.min(18, rowH * 0.62);
  const colW = (RIGHT - LEFT) / cols;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Race bib poster${showBib ? ` ${bib}` : ""}: ${ariaSummary(props)}`}
    >
      <rect x={0} y={0} width={W} height={H} fill={c.paper} />

      {show.furniture &&
        PINS.map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r={17} fill="none" stroke={c.ink} strokeWidth={1.2} />
            <circle cx={cx} cy={cy} r={8} fill={hole} />
          </g>
        ))}

      {/* race band */}
      <g data-block="band" transform={blockTransform(design, "band")}>
        <rect x={M} y={BAND.y} width={W - 2 * M} height={BAND.h} fill={c.accent} />
        {show.title && (
          <text
            x={LEFT}
            y={BAND.y + 72}
            fontFamily={MONO}
            fontWeight={500}
            fontSize={34}
            letterSpacing={5}
            fill={c.paper}
          >
            {title.toUpperCase()}
          </text>
        )}
        <text
          x={RIGHT}
          y={BAND.y + 72}
          textAnchor="end"
          fontFamily={MONO}
          fontSize={22}
          letterSpacing={3}
          fill={c.paper}
        >
          {bandRight}
        </text>
      </g>

      {/* bib number: the runner's bib when shown, else the total distance */}
      <g data-block="numeral" transform={blockTransform(design, "numeral")}>
        <text
          x={W / 2}
          y={655}
          textAnchor="middle"
          fontFamily={NUMERAL}
          fontSize={numeralSize}
          fill={c.ink}
        >
          {numeral}
        </text>
        {!showBib && (
          <text
            x={W / 2}
            y={712}
            textAnchor="middle"
            fontFamily={MONO}
            fontSize={22}
            letterSpacing={9}
            fill={c.ink}
          >
            {units === "mi" ? "MILES" : "KILOMETERS"}
          </text>
        )}
      </g>

      {/* route, split markers and places */}
      <g data-block="map" transform={blockTransform(design, "map")}>
        <g fill="none" stroke={c.route} strokeLinecap="round" strokeLinejoin="round">
          {runs.map((r) => (
            <path key={r.from} d={r.d} strokeWidth={r.width} />
          ))}
        </g>
        {marks.map((m) => (
          <g key={m.index}>
            <circle cx={m.dot[0]} cy={m.dot[1]} r={4.5} fill={c.accent} />
            {!m.hidden && (
              <text
                x={m.text[0]}
                y={m.text[1]}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily={MONO}
                fontWeight={500}
                fontSize={m.size}
                fill={c.accent}
              >
                {m.index}
              </text>
            )}
          </g>
        ))}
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
            fill={c.ink}
          >
            {p.name}
          </text>
        ))}
      </g>

      {/* perforated tear-off strip */}
      <g data-block="strip" transform={blockTransform(design, "strip")}>
        {show.furniture && (
          <g>
            <line
              x1={M}
              y1={PERF_Y}
              x2={W - M}
              y2={PERF_Y}
              stroke={c.ink}
              strokeWidth={2}
              strokeDasharray="2 9"
              strokeLinecap="round"
            />
            <path d={`M${M} ${PERF_Y - 9} l9 9 l-9 9 Z`} fill={c.ink} />
            <path d={`M${W - M} ${PERF_Y - 9} l-9 9 l9 9 Z`} fill={c.ink} />
          </g>
        )}
        {entries.map((e, i) => {
          const x = LEFT + (i % statCols) * statColW;
          const y = STRIP_TOP + Math.floor(i / statCols) * statRowH;
          return (
            <g key={e.id}>
              <text
                x={x}
                y={y + 14}
                fontFamily={MONO}
                fontSize={11}
                letterSpacing={2}
                fill={c.muted}
              >
                {e.label.toUpperCase()}
              </text>
              <text x={x} y={y + 36} fontFamily={MONO} fontWeight={500} fontSize={19} fill={c.ink}>
                {e.value}
              </text>
            </g>
          );
        })}
        {show.splits && (
          <g>
            <text
              x={LEFT}
              y={splitsTop + 12}
              fontFamily={MONO}
              fontWeight={500}
              fontSize={13}
              letterSpacing={3}
              fill={c.ink}
            >
              {`SPLITS · ${U}`}
            </text>
            {splits.map((s, i) => {
              const x = LEFT + (i % cols) * colW;
              const y = splitsTop + 22 + Math.floor(i / cols) * rowH + rowH * 0.7;
              const label = isPartial(s, units) ? "FIN" : String(s.index).padStart(2, "0");
              return (
                <g key={s.index}>
                  <text x={x} y={y} fontFamily={MONO} fontSize={splitFont * 0.75} fill={c.muted}>
                    {label}
                  </text>
                  <text
                    x={x + splitFont * 2.2}
                    y={y}
                    fontFamily={MONO}
                    fontSize={splitFont}
                    fill={s.index === slowest ? c.accent : c.ink}
                  >
                    {s.seconds === null ? "—" : formatDuration(s.seconds)}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </g>

      <PaceLegend
        x={400}
        y={H - M}
        widths={STROKE}
        stroke={c.route}
        text={c.muted}
        show={paceNorm !== null}
      />

      {/* footer — attribution always prints (ODbL) */}
      <text x={LEFT} y={H - M} fontFamily={MONO} fontSize={12} letterSpacing={1} fill={c.muted}>
        © OpenStreetMap contributors
      </text>
      <text
        x={RIGHT}
        y={H - M}
        textAnchor="end"
        fontFamily={MONO}
        fontSize={12}
        letterSpacing={1}
        fill={c.muted}
      >
        SPL:TS · 12 × 16 IN
      </text>
    </svg>
  );
}

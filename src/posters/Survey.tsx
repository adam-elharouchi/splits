import { line } from "d3-shape";
import { formatDate, formatDuration } from "../lib/format";
import { formatDegrees, formatScale, graticuleLines, graticuleStep } from "../lib/geo/graticule";
import { boxAround, layoutLabels, layoutMarkers } from "../lib/geo/labels";
import { fitMap, type XY } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import { elevationProfile } from "../lib/profile";
import { markerSize } from "../lib/scale";
import { blockTransform } from "../lib/design";
import { isPartial, slowestSplit } from "../lib/splits";
import { ariaSummary, statEntries } from "../lib/stats";
import { METERS_PER_UNIT } from "../lib/types";
import { PaceLegend } from "./PaceLegend";
import type { PosterProps } from "./types";

/* A USGS topographic quadrangle. Colors come from the design palette:
   paper, ink (text), accent (contour brown), route (route green). */

const SERIF = "'Source Serif 4', serif"; // quoted: a bare family name can't start with a digit
const MONO = "IBM Plex Mono";

const W = 1200;
const H = 1600;
const M = 80;

const NEAT_X = 150;
const NEAT_Y = 150;
const NEAT_W = 900;
const NEAT_MAX_H = 1000;
const NEAT_MIN_H = 560;
const INSET = 60; // route fit inset inside the neatline
const BLOCK_X = 660;
const BLOCK_W = 390;
const BLOCK_BOTTOM = 1496;
/** Line weight by pace quintile, fastest → slowest (viewBox units). */
export const STROKE = [1.5, 2.5, 4, 5.5, 7] as const;
const MARKER = { base: 11, max: 30 };
const FT_PER_M = 3.28084;

const pathOf = line<XY>().digits(1);

/** 2.5/60° → "2′30″". */
function formatMinutes(deg: number): string {
  const totalSec = Math.round(deg * 3600);
  const m = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return sec ? `${m}′${String(sec).padStart(2, "0")}″` : `${m}′`;
}

export function Survey(props: PosterProps) {
  const { points, offsetM, paceNorm, splits, markers, stats, units, title, labels, design } = props;
  const { palette: c, show } = design;
  const PAPER = c.paper;
  const TEXT = c.ink;
  const BROWN = c.accent;
  const GREEN = c.route;
  const entries = statEntries({ stats, splits, units }, show);
  // title block grows upward with the number of stat rows
  const rowCount = entries.length + 1; // + scale
  const BLOCK = { x: BLOCK_X, width: BLOCK_W, height: 190 + rowCount * 24, y: 0 };
  BLOCK.y = BLOCK_BOTTOM - BLOCK.height;
  // Fit the neatline to the route: wide courses get a shorter sheet and a big profile.
  const probe = fitMap(points, {
    x: NEAT_X + INSET,
    y: NEAT_Y + INSET,
    width: NEAT_W - 2 * INSET,
    height: NEAT_MAX_H - 2 * INSET,
  });
  const probeYs = points.map((p) => probe.project(p)[1]);
  const routeH = probeYs.length ? Math.max(...probeYs) - Math.min(...probeYs) : 0;
  const neatH = Math.min(NEAT_MAX_H, Math.max(NEAT_MIN_H, routeH + 2 * INSET));
  const NEAT = { x: NEAT_X, y: NEAT_Y, width: NEAT_W, height: neatH };
  const MAP = {
    x: NEAT_X + INSET,
    y: NEAT_Y + INSET,
    width: NEAT_W - 2 * INSET,
    height: neatH - 2 * INSET,
  };
  const neatBottom = NEAT_Y + neatH;
  // compact: profile spans the sheet above the title block; tall: profile sits beside it
  const compact = neatBottom <= 880;
  const PROFILE = compact
    ? { x: NEAT_X, y: neatBottom + 110, width: NEAT_W, height: BLOCK.y - 70 - (neatBottom + 110) }
    : { x: NEAT_X, y: 1262, width: 450, height: 170 };
  const map = fitMap(points, MAP);
  const xy = points.map(map.project);
  const runs = strokeRuns(xy, paceNorm, STROKE);
  const marks = show.markers
    ? layoutMarkers(
        xy,
        markers,
        map.project,
        (g) => markerSize(g, units, MARKER.base, MARKER.max),
        { runs },
      )
    : [];
  const places = layoutLabels(
    xy,
    show.labels ? labels.map((l) => ({ name: l.name, at: map.project(l) })) : [],
    {
      fontSize: 21,
      charWidth: 0.44,
      offsets: [24, 40],
      frame: { x: NEAT.x + 10, y: NEAT.y + 10, w: NEAT.width - 20, h: NEAT.height - 20 },
      taken: marks.flatMap((m) =>
        m.hidden ? [boxAround(m.dot, 6)] : [m.box, boxAround(m.dot, 6)],
      ),
    },
  );

  // graticule across the neatline
  const nw = map.invert([NEAT.x, NEAT.y]);
  const se = map.invert([NEAT.x + NEAT.width, NEAT.y + NEAT.height]);
  const latStep = nw && se ? graticuleStep(se.lat, nw.lat, compact ? 4 : 6) : 0;
  const latLines = nw && se ? graticuleLines(se.lat, nw.lat, latStep) : [];
  const lonLines = nw && se ? graticuleLines(nw.lon, se.lon, graticuleStep(nw.lon, se.lon, 5)) : [];
  const midLat = nw && se ? (nw.lat + se.lat) / 2 : 0;
  const midLon = nw && se ? (nw.lon + se.lon) / 2 : 0;

  // map scale (paper: 1 viewBox unit = 0.01 in = 0.000254 m)
  const mPerUnit = map.metersPerUnit(midLat);
  const scale = formatScale(mPerUnit / 0.000254);
  const unitM = METERS_PER_UNIT[units];
  const barLen = unitM / mPerUnit;
  const barScale = barLen > 260 ? 0.5 : barLen < 60 ? 2 : 1;

  // profile
  const profile = elevationProfile(points, PROFILE, 4);
  const toDisplay = (m: number) => (units === "mi" ? m * FT_PER_M : m);
  const eleUnit = units === "mi" ? "FT" : "M";
  const shownM = points[points.length - 1]?.dist ?? 0;
  const ticks: { x: number; k: number }[] = [];
  for (let k = Math.ceil(offsetM / unitM); k * unitM <= offsetM + shownM; k++) {
    if (shownM > 0)
      ticks.push({ x: PROFILE.x + ((k * unitM - offsetM) / shownM) * PROFILE.width, k });
  }

  const slowest = slowestSplit(splits, units);
  const splitCols = splits.length > 30 ? 4 : 3;
  const splitRowH = Math.min(
    20,
    (BLOCK_BOTTOM - (BLOCK.y + 126)) / Math.ceil(splits.length / splitCols),
  );
  const date = stats.date ? formatDate(stats.date) : "";

  const rows: [string, string][] = [
    ...entries.map((e): [string, string] => [e.label.toUpperCase(), e.value]),
    ["SCALE", scale],
  ];
  const rowsTop = BLOCK.y + 126;
  const barY = rowsTop + rows.length * 24 + 8;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Survey map poster: ${ariaSummary(props)}`}
    >
      <rect x={0} y={0} width={W} height={H} fill={PAPER} />

      <g data-block="map" transform={blockTransform(design, "map")}>
        {/* graticule */}
        {show.graticule && (
          <g stroke={BROWN} strokeWidth={0.7} strokeOpacity={0.55}>
            {latLines.map((lat) => {
              const y = map.project({ lat, lon: midLon })[1];
              return <line key={`lat${lat}`} x1={NEAT.x} y1={y} x2={NEAT.x + NEAT.width} y2={y} />;
            })}
            {lonLines.map((lon) => {
              const x = map.project({ lat: midLat, lon })[0];
              return <line key={`lon${lon}`} x1={x} y1={NEAT.y} x2={x} y2={NEAT.y + NEAT.height} />;
            })}
          </g>
        )}
        {show.graticule && (
          <g fontFamily={MONO} fontSize={11} fill={TEXT} letterSpacing={0.5}>
            {latLines.map((lat) => {
              const y = map.project({ lat, lon: midLon })[1];
              const label = formatDegrees(lat, "lat");
              return (
                <g key={`latl${lat}`}>
                  <line x1={NEAT.x - 6} y1={y} x2={NEAT.x} y2={y} stroke={TEXT} strokeWidth={1} />
                  <line
                    x1={NEAT.x + NEAT.width}
                    y1={y}
                    x2={NEAT.x + NEAT.width + 6}
                    y2={y}
                    stroke={TEXT}
                    strokeWidth={1}
                  />
                  <text x={NEAT.x - 10} y={y} textAnchor="end" dominantBaseline="central">
                    {label}
                  </text>
                  <text x={NEAT.x + NEAT.width + 10} y={y} dominantBaseline="central">
                    {label}
                  </text>
                </g>
              );
            })}
            {lonLines.map((lon) => {
              const x = map.project({ lat: midLat, lon })[0];
              const label = formatDegrees(lon, "lon");
              return (
                <g key={`lonl${lon}`}>
                  <line x1={x} y1={NEAT.y - 6} x2={x} y2={NEAT.y} stroke={TEXT} strokeWidth={1} />
                  <line
                    x1={x}
                    y1={NEAT.y + NEAT.height}
                    x2={x}
                    y2={NEAT.y + NEAT.height + 6}
                    stroke={TEXT}
                    strokeWidth={1}
                  />
                  <text x={x} y={NEAT.y - 14} textAnchor="middle">
                    {label}
                  </text>
                  <text x={x} y={NEAT.y + NEAT.height + 22} textAnchor="middle">
                    {label}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* neatline */}
        <rect
          x={NEAT.x}
          y={NEAT.y}
          width={NEAT.width}
          height={NEAT.height}
          fill="none"
          stroke={TEXT}
          strokeWidth={1.6}
        />

        {/* route — stroke width tracks pace */}
        <g fill="none" stroke={GREEN} strokeLinecap="round" strokeLinejoin="round">
          {runs.map((r) => (
            <path key={r.from} d={r.d} strokeWidth={r.width} />
          ))}
        </g>

        {/* split markers as benchmarks — size tracks climb */}
        {marks.map((m) => {
          const [x, y] = m.dot;
          const [tx, ty] = m.text;
          const size = m.size;
          return (
            <g key={m.index}>
              <circle cx={x} cy={y} r={3.5} fill={PAPER} stroke={BROWN} strokeWidth={1.4} />
              {!m.hidden && (
                <text
                  x={tx}
                  y={ty}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily={MONO}
                  fontSize={size}
                  fill={BROWN}
                >
                  {m.index}
                </text>
              )}
            </g>
          );
        })}

        {/* place names, italic like a quad sheet (OpenStreetMap) */}
        {places.map((p) => (
          <text
            key={`${p.name}-${p.x}`}
            x={p.x}
            y={p.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={SERIF}
            fontStyle="italic"
            fontSize={21}
            fill={TEXT}
          >
            {p.name}
          </text>
        ))}
      </g>

      {/* hachured elevation profile */}
      {show.profile && (
        <g data-block="profile" transform={blockTransform(design, "profile")}>
          <text
            x={PROFILE.x}
            y={PROFILE.y - 26}
            fontFamily={MONO}
            fontSize={12}
            letterSpacing={2}
            fill={TEXT}
          >
            {`ELEVATION PROFILE · ${eleUnit}`}
          </text>
          {profile ? (
            <g>
              <g stroke={BROWN} strokeWidth={0.8}>
                {profile.hachures.map(([a, b]) => (
                  <line key={a[0]} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
                ))}
              </g>
              <path d={pathOf(profile.line) ?? ""} fill="none" stroke={BROWN} strokeWidth={1.6} />
              <g fontFamily={MONO} fontSize={10} fill={TEXT}>
                <text x={PROFILE.x + PROFILE.width + 8} y={PROFILE.y + 4}>
                  {Math.round(toDisplay(Math.max(profile.max, profile.min + 10)))}
                </text>
                <text x={PROFILE.x + PROFILE.width + 8} y={PROFILE.y + PROFILE.height}>
                  {Math.round(toDisplay(profile.min))}
                </text>
              </g>
            </g>
          ) : (
            <text
              x={PROFILE.x}
              y={PROFILE.y + PROFILE.height / 2}
              fontFamily={MONO}
              fontSize={12}
              letterSpacing={2}
              fill={TEXT}
            >
              NO ELEVATION IN FILE
            </text>
          )}
          <line
            x1={PROFILE.x}
            y1={PROFILE.y + PROFILE.height}
            x2={PROFILE.x + PROFILE.width}
            y2={PROFILE.y + PROFILE.height}
            stroke={TEXT}
            strokeWidth={1}
          />
          <g fontFamily={MONO} fontSize={10} fill={TEXT}>
            {ticks.map(({ x, k }) => (
              <g key={k}>
                <line
                  x1={x}
                  y1={PROFILE.y + PROFILE.height}
                  x2={x}
                  y2={PROFILE.y + PROFILE.height + (k % 5 === 0 ? 8 : 4)}
                  stroke={TEXT}
                  strokeWidth={1}
                />
                {k % 5 === 0 && (
                  <text x={x} y={PROFILE.y + PROFILE.height + 22} textAnchor="middle">
                    {k}
                  </text>
                )}
              </g>
            ))}
          </g>
        </g>
      )}

      {/* title block */}
      <g data-block="block" transform={blockTransform(design, "block")}>
        <rect
          x={BLOCK.x}
          y={BLOCK.y}
          width={BLOCK.width}
          height={BLOCK.height}
          fill="none"
          stroke={TEXT}
          strokeWidth={1.2}
        />
        {show.title && (
          <text
            x={BLOCK.x + 20}
            y={BLOCK.y + 50}
            fontFamily={SERIF}
            fontStyle="italic"
            fontSize={title.length > 18 ? 28 : 36}
            fill={TEXT}
          >
            {title}
          </text>
        )}
        <text
          x={BLOCK.x + 20}
          y={BLOCK.y + 78}
          fontFamily={MONO}
          fontSize={11}
          letterSpacing={2}
          fill={TEXT}
        >
          {`ROUTE SHEET${date && show.date ? ` · ${date}` : ""}`}
        </text>
        <line
          x1={BLOCK.x + 20}
          y1={BLOCK.y + 96}
          x2={BLOCK.x + BLOCK.width - 20}
          y2={BLOCK.y + 96}
          stroke={TEXT}
          strokeWidth={0.8}
        />
        <g fontFamily={MONO} fontSize={13} fill={TEXT}>
          {rows.map(([k, v], i) => (
            <g key={k}>
              <text x={BLOCK.x + 20} y={rowsTop + i * 24} letterSpacing={1.5} fontSize={11}>
                {k}
              </text>
              <text x={BLOCK.x + 160} y={rowsTop + i * 24}>
                {v}
              </text>
            </g>
          ))}
        </g>
        {/* scale bar */}
        <g transform={`translate(${BLOCK.x + 20} ${barY})`}>
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={(i * barLen * barScale) / 4}
              y={0}
              width={(barLen * barScale) / 4}
              height={6}
              fill={i % 2 === 0 ? TEXT : PAPER}
              stroke={TEXT}
              strokeWidth={0.8}
            />
          ))}
          <g fontFamily={MONO} fontSize={10} fill={TEXT}>
            <text x={0} y={22}>
              0
            </text>
            <text x={barLen * barScale + 6} y={7}>
              {`${barScale} ${units.toUpperCase()}`}
            </text>
          </g>
        </g>
        <text
          x={BLOCK.x + 20}
          y={BLOCK.y + BLOCK.height - 14}
          fontFamily={MONO}
          fontSize={9.5}
          letterSpacing={1}
          fill={TEXT}
        >
          FIGURE SIZE · CLIMB
        </text>
      </g>

      {/* map notes, lower left (compact layout only) */}
      {compact && (
        <g data-block="notes" transform={blockTransform(design, "notes")}>
          <g fontFamily={MONO} fontSize={11} letterSpacing={1.5} fill={TEXT}>
            {[
              "MERCATOR PROJECTION · WGS 84",
              ...(show.graticule ? [`GRATICULE ${formatMinutes(latStep)}`] : []),
              "ROUTE TRIMMED AT BOTH ENDS",
            ].map((t, i) => (
              <text key={t} x={NEAT_X} y={BLOCK.y + 22 + i * 22}>
                {t}
              </text>
            ))}
          </g>
          {show.splits && (
            <g fontFamily={MONO} fill={TEXT}>
              <text x={NEAT_X} y={BLOCK.y + 104} fontSize={11} letterSpacing={2}>
                {`SPLITS · ${units.toUpperCase()}`}
              </text>
              {splits.map((s, i) => {
                const perCol = Math.ceil(splits.length / splitCols);
                const x = NEAT_X + Math.floor(i / perCol) * (450 / splitCols);
                const y = BLOCK.y + 126 + (i % perCol) * splitRowH;
                return (
                  <g key={s.index} fontSize={Math.min(12, splitRowH * 0.8)}>
                    <text x={x} y={y} fill={BROWN}>
                      {isPartial(s, units) ? "FIN" : String(s.index).padStart(2, "0")}
                    </text>
                    <text x={x + 30} y={y} fill={s.index === slowest ? BROWN : TEXT}>
                      {s.seconds === null ? "—" : formatDuration(s.seconds)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </g>
      )}

      <PaceLegend
        x={BLOCK_X - 40}
        y={H - M}
        widths={STROKE}
        stroke={GREEN}
        text={TEXT}
        show={paceNorm !== null}
      />

      {/* footer */}
      <text x={NEAT.x} y={H - M} fontFamily={MONO} fontSize={11} letterSpacing={1} fill={TEXT}>
        © OpenStreetMap contributors
      </text>
    </svg>
  );
}

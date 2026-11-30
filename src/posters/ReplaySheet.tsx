import { line } from "d3-shape";
import { useMemo } from "react";
import { formatDate, formatDistance, formatDuration } from "../lib/format";
import { layoutMarkers, nearestIndex } from "../lib/geo/labels";
import { fitProjection, type XY } from "../lib/geo/project";
import { strokeRuns } from "../lib/geo/segments";
import {
  clockAt,
  currentPlace,
  indexAt,
  markersPassed,
  paceAt,
  replayTimeline,
} from "../lib/replay";
import { markerSize } from "../lib/scale";
import { headlineDistance } from "../lib/splits";
import type { PosterProps } from "./types";

/* Replay sheet, in the poster's palette. Rendered live; not part of export. */
const GROTESK = "Schibsted Grotesk";
const MONO = "IBM Plex Mono";
const W = 1200;
const H = 1600;
const MAP = { x: 120, y: 470, width: 960, height: 800 };
const BAR = { x: 120, y: 1400, width: 960 };
const STROKE = [2.5, 4, 6.5, 9, 12] as const;

const pathOf = line<XY>().digits(1);

type Props = { poster: PosterProps; progress: number };

/** One frame of the replay at progress 0–1: the line drawn so far, race clock, pace and place. */
export function ReplaySheet({ poster, progress }: Props) {
  const { points, paceNorm, markers, stats, units, title, labels, offsetM, design } = poster;
  const c = design.palette;

  const scene = useMemo(() => {
    const project = fitProjection(points, MAP);
    const xy = points.map(project);
    const runs = strokeRuns(xy, paceNorm, STROKE);
    const marks = layoutMarkers(xy, markers, project, (g) => markerSize(g, units, 14, 36), {
      runs,
    });
    const order = labels
      .map((l) => ({ idx: nearestIndex(xy, project(l)), name: l.name }))
      .sort((a, b) => a.idx - b.idx);
    return { xy, runs, marks, order, ghost: pathOf(xy) ?? "" };
  }, [points, paceNorm, markers, units, labels]);
  const tl = useMemo(() => replayTimeline(points, stats), [points, stats]);

  const finished = progress >= 1;
  const clock = clockAt(tl, progress);
  const i = Math.max(0, indexAt(tl, clock));
  const here = scene.xy[i] ?? [0, 0];
  const d = points[i]?.dist ?? 0;
  const done = scene.runs.filter((r) => r.to <= i);
  const current = scene.runs.find((r) => r.from <= i && r.to > i);
  const partial = current ? (pathOf(scene.xy.slice(current.from, i + 1)) ?? "") : "";
  const passed = new Set(markersPassed(markers, offsetM, d, units).map((m) => m.index));
  const placeN = currentPlace(
    scene.order.map((o) => o.idx),
    i,
  );
  const place = placeN >= 0 ? scene.order[placeN]?.name : scene.order[0]?.name;
  const pace = paceAt(points, tl, i, units);
  const U = units.toUpperCase();
  const fullM = headlineDistance(stats);
  const runM = finished ? fullM : Math.min(offsetM + d, fullM);
  const clockText = tl.hasTime ? formatDuration(clock) : "—:—";
  const hud: [string, string][] = [
    ["Distance", `${formatDistance(runM, units)} ${U}`],
    ["Pace", pace === null ? "—" : `${formatDuration(pace)} /${U}`],
    ["Near", place?.toUpperCase() ?? "—"],
  ];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Replay of ${title}: ${formatDistance(runM, units)} of ${formatDistance(fullM, units)} ${units}${tl.hasTime ? `, race clock ${clockText}` : ""}${place ? `, near ${place}` : ""}`}
    >
      <rect width={W} height={H} fill={c.paper} />
      <text x={120} y={140} fontFamily={GROTESK} fontWeight={700} fontSize={34} fill={c.ink}>
        {title}
      </text>
      <text x={120} y={178} fontFamily={MONO} fontSize={16} letterSpacing={2} fill={c.muted}>
        {stats.date ? formatDate(stats.date) : ""}
      </text>

      {/* race clock */}
      <text
        x={112}
        y={340}
        fontFamily={GROTESK}
        fontWeight={700}
        fontSize={150}
        letterSpacing={-4}
        fill={c.ink}
      >
        {clockText}
      </text>
      {hud.map(([k, v], n) => (
        <g key={k}>
          <text
            x={120 + n * 330}
            y={392}
            fontFamily={MONO}
            fontSize={13}
            letterSpacing={2}
            fill={c.muted}
          >
            {k.toUpperCase()}
          </text>
          <text
            x={120 + n * 330}
            y={428}
            fontFamily={MONO}
            fontWeight={500}
            fontSize={26}
            fill={c.ink}
          >
            {v}
          </text>
        </g>
      ))}

      {/* the course, then the run drawing over it */}
      <path d={scene.ghost} fill="none" stroke={c.muted} strokeOpacity={0.35} strokeWidth={2} />
      <g fill="none" stroke={c.route} strokeLinecap="round" strokeLinejoin="round">
        {(finished ? scene.runs : done).map((r) => (
          <path key={r.from} d={r.d} strokeWidth={r.width} />
        ))}
        {current && !finished && <path d={partial} strokeWidth={current.width} />}
      </g>
      {scene.marks
        .filter((m) => !m.hidden && (finished || passed.has(m.index)))
        .map((m) => (
          <text
            key={m.index}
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
        ))}
      <circle cx={here[0]} cy={here[1]} r={18} fill={c.accent} fillOpacity={0.2} />
      <circle cx={here[0]} cy={here[1]} r={8} fill={c.accent} />

      {/* progress along the full distance */}
      <line
        x1={BAR.x}
        y1={BAR.y}
        x2={BAR.x + BAR.width}
        y2={BAR.y}
        stroke={c.muted}
        strokeWidth={2}
      />
      <line
        x1={BAR.x}
        y1={BAR.y}
        x2={BAR.x + (runM / fullM) * BAR.width}
        y2={BAR.y}
        stroke={c.accent}
        strokeWidth={6}
      />
      <text x={BAR.x} y={BAR.y + 40} fontFamily={MONO} fontSize={16} letterSpacing={2} fill={c.ink}>
        {`${formatDistance(runM, units)} OF ${formatDistance(fullM, units)} ${U}`}
      </text>
      <text x={120} y={H - 80} fontFamily={MONO} fontSize={12} letterSpacing={1} fill={c.muted}>
        © OpenStreetMap contributors
      </text>
    </svg>
  );
}

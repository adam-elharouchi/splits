import { geoMercator } from "d3-geo";
import type { LineString } from "geojson";
import type { LatLon } from "../types";

export type Rect = { x: number; y: number; width: number; height: number };
export type XY = [number, number];
export type Projector = (p: LatLon) => XY;

/**
 * Mercator projection fitted so the route fills `frame` (aspect preserved,
 * north up). Degenerate routes (empty, single point) project to the frame center.
 */
export function fitProjection(points: readonly LatLon[], frame: Rect): Projector {
  const center: XY = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  const centerOnly: Projector = () => center;

  const first = points[0];
  if (!first) return centerOnly;
  const spread = points.some(
    (p) => Math.abs(p.lat - first.lat) > 1e-9 || Math.abs(p.lon - first.lon) > 1e-9,
  );
  if (!spread) return centerOnly;

  const line: LineString = { type: "LineString", coordinates: points.map((p) => [p.lon, p.lat]) };
  const projection = geoMercator().fitExtent(
    [
      [frame.x, frame.y],
      [frame.x + frame.width, frame.y + frame.height],
    ],
    line,
  );

  return (p) => {
    const xy = projection([p.lon, p.lat]);
    if (!xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) return center;
    return [xy[0], xy[1]];
  };
}

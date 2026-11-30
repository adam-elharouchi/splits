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

const EARTH_RADIUS_M = 6_371_008.8;

export type FittedMap = {
  project: Projector;
  /** Inverse projection; null outside the projection's domain. */
  invert: (xy: XY) => { lat: number; lon: number } | null;
  /** Ground meters covered by one viewBox unit at a latitude. */
  metersPerUnit: (lat: number) => number;
};

/** Like fitProjection, but also exposes the inverse and the map scale. */
export function fitMap(points: readonly LatLon[], frame: Rect): FittedMap {
  const project = fitProjection(points, frame);
  const coords = points.map((p) => [p.lon, p.lat]);
  const spread =
    points.length > 1 && coords.some((c) => c[0] !== coords[0]?.[0] || c[1] !== coords[0]?.[1]);
  const line: LineString = {
    type: "LineString",
    coordinates: spread
      ? coords
      : [
          [0, 0],
          [0.01, 0.01],
        ],
  };
  const projection = geoMercator().fitExtent(
    [
      [frame.x, frame.y],
      [frame.x + frame.width, frame.y + frame.height],
    ],
    line,
  );
  const k = projection.scale();
  return {
    project,
    invert: (xy) => {
      const ll = projection.invert?.(xy);
      return ll ? { lon: ll[0], lat: ll[1] } : null;
    },
    metersPerUnit: (lat) => (EARTH_RADIUS_M * Math.cos((lat * Math.PI) / 180)) / k,
  };
}

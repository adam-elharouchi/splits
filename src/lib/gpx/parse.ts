import type { ParsedTrack, TrackPoint } from "../types";
import { haversine } from "./metrics";

export type GpxErrorCode = "malformed" | "empty";

export class GpxError extends Error {
  readonly code: GpxErrorCode;
  constructor(code: GpxErrorCode, message: string) {
    super(message);
    this.name = "GpxError";
    this.code = code;
  }
}

/** Local name without any namespace prefix (works for default and prefixed namespaces). */
const local = (el: Element): string => el.localName || el.nodeName.split(":").pop() || "";

/** All descendants of `root` with the given local name, in document order. */
function descendants(root: Document | Element, name: string): Element[] {
  return Array.from(root.getElementsByTagName("*")).filter((el) => local(el) === name);
}

/** Text of the first direct child with the given local name. */
function childText(el: Element, name: string): string | null {
  for (const c of Array.from(el.children)) {
    if (local(c) === name) return c.textContent?.trim() ?? null;
  }
  return null;
}

type RawPoint = Omit<TrackPoint, "dist">;

function readPoint(el: Element): RawPoint | null {
  const latAttr = el.getAttribute("lat");
  const lonAttr = el.getAttribute("lon");
  if (latAttr === null || lonAttr === null || latAttr.trim() === "" || lonAttr.trim() === "") {
    return null;
  }
  const lat = Number(latAttr);
  const lon = Number(lonAttr);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  const eleText = childText(el, "ele");
  const ele = eleText ? Number(eleText) : Number.NaN;
  const timeText = childText(el, "time");
  const ms = timeText ? Date.parse(timeText) : Number.NaN;
  return {
    lat,
    lon,
    ele: Number.isFinite(ele) ? ele : null,
    time: Number.isFinite(ms) ? new Date(ms) : null,
  };
}

/**
 * GPX XML → points. Reads trkpt across all trkseg; falls back to rtept when the
 * file has no track points. Drops invalid points and consecutive duplicates.
 * Gaps between segments add distance (dist) but are recorded in segmentStarts
 * so they never count as moving time.
 */
export function parseGpx(xml: string, parser: DOMParser = new DOMParser()): ParsedTrack {
  const doc = parser.parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0 || !doc.documentElement) {
    throw new GpxError("malformed", "This file isn't valid GPX XML.");
  }

  let rawSegments: Element[][] = descendants(doc, "trkseg").map((seg) =>
    Array.from(seg.children).filter((c) => local(c) === "trkpt"),
  );
  if (rawSegments.every((s) => s.length === 0)) {
    rawSegments = descendants(doc, "rte").map((rte) =>
      Array.from(rte.children).filter((c) => local(c) === "rtept"),
    );
  }

  const points: TrackPoint[] = [];
  const segmentStarts: number[] = [];
  for (const seg of rawSegments) {
    let started = false;
    for (const el of seg) {
      const p = readPoint(el);
      if (!p) continue;
      const prev = points[points.length - 1];
      if (started && prev && prev.lat === p.lat && prev.lon === p.lon) continue;
      if (!started) {
        segmentStarts.push(points.length);
        started = true;
      }
      const dist = prev ? prev.dist + haversine(prev, p) : 0;
      points.push({ ...p, dist });
    }
  }

  if (points.length < 2) {
    throw new GpxError("empty", "No usable track points in this file.");
  }

  const trkName = descendants(doc, "trk")[0];
  const rteName = descendants(doc, "rte")[0];
  const metadata = descendants(doc, "metadata")[0];
  const name =
    (trkName && childText(trkName, "name")) ||
    (rteName && childText(rteName, "name")) ||
    (metadata && childText(metadata, "name")) ||
    null;

  return {
    points,
    segmentStarts,
    name,
    hasTime: points.some((p) => p.time !== null),
    hasEle: points.some((p) => p.ele !== null),
  };
}

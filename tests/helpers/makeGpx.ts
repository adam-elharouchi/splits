/**
 * Builds synthetic GPX strings for exact-math tests.
 * Distances along a meridian: 1° latitude = 111,195.08 m on the IUGG mean sphere.
 */
export const M_PER_DEG_LAT = (2 * Math.PI * 6_371_008.8) / 360;

export type Pt = {
  lat: number | string;
  lon: number | string;
  ele?: number | null;
  time?: Date | null;
};

type Options = {
  kind?: "trk" | "rte";
  segments: Pt[][];
  name?: string;
  namespaced?: boolean;
  /** Raw XML appended inside the first segment (junk points, extensions). */
  rawInFirstSegment?: string[];
};

const ptXml = (tag: string, p: Pt): string => {
  const ele = p.ele === undefined || p.ele === null ? "" : `<ele>${p.ele}</ele>`;
  const time = p.time ? `<time>${p.time.toISOString()}</time>` : "";
  return `<${tag} lat="${p.lat}" lon="${p.lon}">${ele}${time}</${tag}>`;
};

export function makeGpx({
  kind = "trk",
  segments,
  name,
  namespaced = true,
  rawInFirstSegment = [],
}: Options): string {
  const ns = namespaced ? ' xmlns="http://www.topografix.com/GPX/1/1"' : "";
  const nameXml = name ? `<name>${name}</name>` : "";
  let body: string;
  if (kind === "rte") {
    const pts = segments.flat().map((p) => ptXml("rtept", p));
    body = `<rte>${nameXml}${pts.join("")}${rawInFirstSegment.join("")}</rte>`;
  } else {
    const segs = segments.map(
      (seg, i) =>
        `<trkseg>${seg.map((p) => ptXml("trkpt", p)).join("")}${i === 0 ? rawInFirstSegment.join("") : ""}</trkseg>`,
    );
    body = `<trk>${nameXml}${segs.join("")}</trk>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="test"${ns}>${body}</gpx>`;
}

/** n points stepDeg apart going north along `lon`. */
export function meridian(n: number, stepDeg = 0.01, start = { lat: 0, lon: 0 }): Pt[] {
  return Array.from({ length: n }, (_, i) => ({ lat: start.lat + i * stepDeg, lon: start.lon }));
}

/** A northbound straight line of `meters`, one point every `stepM`, optionally timed and elevated. */
export function straight({
  meters,
  stepM = 10,
  secPerM = null,
  start = { lat: 42, lon: -71 },
  startTime = Date.UTC(2026, 3, 20, 14, 0, 0),
  ele = null,
}: {
  meters: number;
  stepM?: number;
  secPerM?: number | null;
  start?: { lat: number; lon: number };
  startTime?: number;
  ele?: ((distM: number) => number) | null;
}): Pt[] {
  const n = Math.round(meters / stepM) + 1;
  return Array.from({ length: n }, (_, i) => {
    const d = i * stepM;
    return {
      lat: start.lat + d / M_PER_DEG_LAT,
      lon: start.lon,
      ele: ele ? ele(d) : null,
      time: secPerM === null ? null : new Date(startTime + d * secPerM * 1000),
    };
  });
}

const MILE = 1609.344;

export const cases = {
  /** 4 points 0.01° apart: 3 × 1111.95 m = 3335.85 m. */
  meridian4: () => makeGpx({ segments: [meridian(4)] }),

  /** 10 miles at exactly 8:00/mi with timestamps. */
  straight10mi: () =>
    makeGpx({
      segments: [straight({ meters: 10 * MILE, stepM: MILE / 160, secPerM: 480 / MILE })],
    }),

  /** Two segments: 1 km, a 10-minute pause with a 100 m jump, then 1 km. 5:00/km while moving. */
  multiSeg: () => {
    const a = straight({ meters: 1000, secPerM: 0.3 });
    const lastA = a[a.length - 1];
    const resumeLat = Number(lastA?.lat ?? 0) + 100 / M_PER_DEG_LAT;
    const resumeTime = (lastA?.time?.getTime() ?? 0) + 600_000;
    const b = straight({
      meters: 1000,
      secPerM: 0.3,
      start: { lat: resumeLat, lon: -71 },
      startTime: resumeTime,
    });
    return makeGpx({ segments: [a, b] });
  },

  noTime: () => makeGpx({ segments: [straight({ meters: 2000, ele: (d) => d / 100 })] }),

  noEle: () => makeGpx({ segments: [straight({ meters: 2000, secPerM: 0.3 })] }),

  junk: () =>
    makeGpx({
      segments: [
        [
          { lat: 42, lon: -71, ele: 10 },
          { lat: 42, lon: -71, ele: 10 }, // consecutive duplicate
          { lat: "abc", lon: -71 }, // non-numeric
          { lat: 95, lon: -71 }, // out of range
          { lat: 42.001, lon: -71, ele: 11 },
        ],
      ],
      rawInFirstSegment: [
        '<trkpt lon="-71"><ele>5</ele></trkpt>', // missing lat
        '<trkpt lat="42.002" lon="-71"><ele></ele><time>not-a-date</time></trkpt>',
      ],
    }),

  rteOnly: () => makeGpx({ kind: "rte", segments: [meridian(3)], name: "Planned route" }),

  trkAndRte: () =>
    makeGpx({ segments: [meridian(3)] }).replace(
      "</gpx>",
      '<rte><rtept lat="10" lon="10"/><rtept lat="11" lon="10"/></rte></gpx>',
    ),

  unNamespaced: () => makeGpx({ segments: [meridian(3)], namespaced: false }),

  /** 5 km at 5:00/km with a 30 m ramp inside km 3 and ±0.4 m noise everywhere. */
  climb: () =>
    makeGpx({
      segments: [
        straight({
          meters: 5000,
          secPerM: 0.3,
          ele: (d) => {
            const noise = Math.round(d / 10) % 2 ? 0.4 : -0.4;
            const ramp = d < 2000 ? 0 : d > 3000 ? 30 : ((d - 2000) / 1000) * 30;
            return 50 + ramp + noise;
          },
        }),
      ],
    }),

  /** 2 km at 5:00/km with one point teleported 500 m. */
  spike: () => {
    const pts = straight({ meters: 2000, secPerM: 0.3 });
    const p = pts[100];
    if (p) p.lon = -71 + 500 / (M_PER_DEG_LAT * Math.cos((42 * Math.PI) / 180));
    return makeGpx({ segments: [pts] });
  },

  malformed: () => "<gpx><trk><trkseg><trkpt lat='1' lon='2'>",

  empty: () => makeGpx({ segments: [[]] }),

  /** A 42.2 km northbound line ending at the Boston finish on Boylston St. */
  bostonFinish: (meters = 42_195) => {
    const finish = { lat: 42.3499, lon: -71.0784 };
    const start = { lat: finish.lat - meters / M_PER_DEG_LAT, lon: finish.lon };
    return makeGpx({
      segments: [straight({ meters, stepM: 50, secPerM: 0.3, start })],
      name: "Morning Run",
    });
  },
};

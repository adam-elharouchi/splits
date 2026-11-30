/** Candidate graticule spacings, in degrees: 1′ up to 10°. */
const STEPS = [1, 2, 2.5, 5, 10, 15, 20, 30, 60, 120, 300, 600].map((m) => m / 60);

/** The finest step that gives at most `maxLines` lines across [min, max]. */
export function graticuleStep(min: number, max: number, maxLines = 6): number {
  const span = Math.abs(max - min);
  for (const s of STEPS) if (span / s <= maxLines) return s;
  return STEPS[STEPS.length - 1] ?? 10;
}

/** Multiples of `step` strictly inside (min, max). */
export function graticuleLines(min: number, max: number, step: number): number[] {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v < hi - 1e-9; v += step) {
    if (v > lo + 1e-9) out.push(Math.round(v * 1e6) / 1e6);
  }
  return out;
}

/** 42.3333 → "42°20′N"; -71.0833 → "71°05′W". */
export function formatDegrees(value: number, axis: "lat" | "lon"): string {
  const hemi = axis === "lat" ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${deg}°${String(min).padStart(2, "0")}′${hemi}`;
}

/** Round a map-scale denominator to a printer-friendly figure: 63 214 → "1:63 000". */
export function formatScale(denominator: number): string {
  const mag = 10 ** Math.max(0, Math.floor(Math.log10(denominator)) - 1);
  const rounded = Math.round(denominator / mag) * mag;
  return `1:${rounded.toLocaleString("en-US").replace(/,/g, " ")}`;
}

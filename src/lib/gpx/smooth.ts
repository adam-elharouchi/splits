/** Rolling median over an odd window; the window shrinks at the edges. Nulls are skipped. */
export function rollingMedian(xs: readonly (number | null)[], window = 7): (number | null)[] {
  const half = Math.floor(window / 2);
  return xs.map((_, i) => {
    const vals: number[] = [];
    for (let j = Math.max(0, i - half); j <= Math.min(xs.length - 1, i + half); j++) {
      const v = xs[j];
      if (v !== null && v !== undefined && Number.isFinite(v)) vals.push(v);
    }
    if (vals.length === 0) return null;
    vals.sort((a, b) => a - b);
    const mid = Math.floor(vals.length / 2);
    const hi = vals[mid] ?? 0;
    return vals.length % 2 === 1 ? hi : ((vals[mid - 1] ?? hi) + hi) / 2;
  });
}

/** Linear-interpolated percentile, p in [0, 1]. Returns NaN for an empty input. */
export function percentile(xs: readonly number[], p: number): number {
  const sorted = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  const pos = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[Math.min(lo + 1, sorted.length - 1)] ?? a;
  return a + (b - a) * (pos - lo);
}

/** Clamp every value into the [pLo, pHi] percentile band of the series. */
export function clampToPercentiles(
  xs: readonly number[],
  pLo = 0.05,
  pHi = 0.95,
): { values: number[]; lo: number; hi: number } {
  const lo = percentile(xs, pLo);
  const hi = percentile(xs, pHi);
  return { values: xs.map((x) => Math.min(hi, Math.max(lo, x))), lo, hi };
}

/** Map [lo, hi] onto [0, 1]. A flat band (lo === hi) maps everything to 0.5. */
export function normalize(xs: readonly number[], lo: number, hi: number): number[] {
  const span = hi - lo;
  if (!(span > 0)) return xs.map(() => 0.5);
  return xs.map((x) => Math.min(1, Math.max(0, (x - lo) / span)));
}

/**
 * Pace quintile per value: 0 (fastest fifth) … 4 (slowest fifth), from the 20/40/60/80th
 * percentiles of the (already clamped) series. A series with no spread — every pace
 * equal — maps to the middle bucket so the line draws at a uniform middle width.
 */
export function quintileBuckets(xs: readonly number[]): number[] {
  const finite = xs.filter(Number.isFinite);
  if (finite.length === 0) return xs.map(() => 2);
  const lo = Math.min(...finite);
  const hi = Math.max(...finite);
  if (!(hi > lo)) return xs.map(() => 2);
  const cuts = [0.2, 0.4, 0.6, 0.8].map((p) => percentile(finite, p));
  return xs.map((x) => (Number.isFinite(x) ? cuts.filter((c) => x > c).length : 4));
}

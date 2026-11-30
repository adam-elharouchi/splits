import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatSummary,
  sanitizeBib,
} from "../../src/lib/format";
import { markerSize, markerT, paceCurve } from "../../src/lib/scale";

describe("format", () => {
  it("formats durations with and without hours", () => {
    expect(formatDuration(13_267)).toBe("3:41:07");
    expect(formatDuration(506)).toBe("8:26");
  });

  it("formats marathon distance in both units", () => {
    expect(formatDistance(42_195, "mi")).toBe("26.2");
    expect(formatDistance(42_195, "km")).toBe("42.2");
  });

  it("builds the printer-literal summary line", () => {
    expect(formatSummary(42_195, 13_267, "mi")).toBe("26.2 MI · 3:41:07");
    expect(formatSummary(42_195, null, "km")).toBe("42.2 KM");
  });

  it("keeps only up to 6 digits of a bib number", () => {
    expect(sanitizeBib("33266")).toBe("33266");
    expect(sanitizeBib(" No. 33-266! ")).toBe("33266");
    expect(sanitizeBib("12345678")).toBe("123456");
  });

  it("formats dates in UTC", () => {
    expect(formatDate(new Date(Date.UTC(2026, 3, 20, 23, 59)))).toBe("APR 20, 2026");
  });
});

describe("markerT (absolute gain)", () => {
  it("keeps flat splits near base size", () => {
    expect(markerT(5, "mi")).toBeLessThanOrEqual(0.125);
  });

  it("saturates at the full-gain threshold", () => {
    expect(markerT(40, "mi")).toBe(1);
    expect(markerT(200, "mi")).toBe(1);
    expect(markerT(25, "km")).toBe(1);
  });

  it("treats zero, negative and NaN gain as flat", () => {
    expect(markerT(0, "mi")).toBe(0);
    expect(markerT(-4, "mi")).toBe(0);
    expect(markerT(Number.NaN, "mi")).toBe(0);
  });

  it("interpolates sizes between base and max", () => {
    expect(markerSize(20, "mi", 14, 40)).toBe(27);
  });
});

describe("paceCurve", () => {
  it("keeps the ends fixed and preserves order", () => {
    expect(paceCurve(0)).toBe(0);
    expect(paceCurve(1)).toBe(1);
    const xs = [0, 0.05, 0.1, 0.3, 0.6, 0.9, 1];
    const ys = xs.map(paceCurve);
    ys.slice(1).forEach((y, i) => expect(y).toBeGreaterThan(ys[i] ?? 1));
  });

  it("lifts low values so ordinary running spreads across widths", () => {
    expect(paceCurve(0.16)).toBeCloseTo(0.4, 5);
  });

  it("clamps out-of-range and non-finite input", () => {
    expect(paceCurve(-1)).toBe(0);
    expect(paceCurve(4)).toBe(1);
    expect(paceCurve(Number.NaN)).toBe(0.5);
  });
});

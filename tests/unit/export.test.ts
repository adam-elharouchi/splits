// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { embeddedFontCss, FontEmbedError, fontsFor, toBase64 } from "../../src/lib/export/fonts";
import { exportErrorMessage, exportFileName } from "../../src/lib/export/poster";
import { ExportError, isIOS, pngDimensions } from "../../src/lib/export/png";
import { assertSelfContained, SelfContainedError, serializePoster } from "../../src/lib/export/svg";

describe("toBase64", () => {
  it("matches btoa for small input", () => {
    const bytes = new TextEncoder().encode("Splits · 26.2");
    expect(toBase64(bytes.buffer)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("handles buffers larger than one chunk without overflowing", () => {
    const big = new Uint8Array(200_000).map((_, i) => i % 251);
    expect(toBase64(big.buffer)).toBe(Buffer.from(big).toString("base64"));
  });
});

describe("fontsFor", () => {
  const families = (style: "bib" | "survey" | "swiss") =>
    [...new Set(fontsFor(style).map((f) => `${f.family} ${f.weight} ${f.style}`))].sort();

  it("embeds exactly the faces each poster uses", () => {
    expect(families("bib")).toEqual([
      "Anton 400 normal",
      "IBM Plex Mono 400 normal",
      "IBM Plex Mono 500 normal",
    ]);
    expect(families("survey")).toEqual([
      "IBM Plex Mono 400 normal",
      "IBM Plex Mono 500 normal",
      "Source Serif 4 400 italic",
    ]);
    expect(families("swiss")).toEqual([
      "IBM Plex Mono 400 normal",
      "IBM Plex Mono 500 normal",
      "Schibsted Grotesk 400 normal",
      "Schibsted Grotesk 700 normal",
    ]);
  });

  it("includes latin and latin-ext subsets for every face", () => {
    const bib = fontsFor("bib");
    expect(bib).toHaveLength(6);
    expect(bib.filter((f) => f.unicodeRange.startsWith("U+0000-00FF"))).toHaveLength(3);
  });
});

describe("embeddedFontCss", () => {
  const ok = async () => new Response(new Uint8Array([1, 2, 3]));

  it("writes one @font-face per file with an inline woff2 data URL", async () => {
    const css = await embeddedFontCss(fontsFor("bib"), ok);
    expect(css.match(/@font-face/g)).toHaveLength(6);
    expect(css).toContain('font-family:"Anton"');
    expect(css).toContain("src:url(data:font/woff2;base64,AQID)");
    expect(css).toContain("unicode-range:U+0100-02BA");
  });

  it("fails loudly instead of exporting with fallback fonts", async () => {
    await expect(
      embeddedFontCss(fontsFor("bib"), async () => new Response("", { status: 404 })),
    ).rejects.toBeInstanceOf(FontEmbedError);
    await expect(
      embeddedFontCss(fontsFor("bib"), async () => {
        throw new TypeError("offline");
      }),
    ).rejects.toBeInstanceOf(FontEmbedError);
  });
});

describe("serializePoster", () => {
  const make = () => {
    document.body.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1600" role="img"><rect width="1200" height="1600" fill="#F4F1EA"/><text font-family="Anton">33266</text></svg>';
    const svg = document.querySelector("svg");
    if (!svg) throw new Error("no svg");
    return svg;
  };

  it("adds print size and embeds the font CSS first", () => {
    const out = serializePoster(
      make(),
      '@font-face{font-family:"Anton";src:url(data:font/woff2;base64,AA==)}',
    );
    expect(out.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(out).toContain('width="12in"');
    expect(out).toContain('height="16in"');
    expect(out).toContain('viewBox="0 0 1200 1600"');
    expect(out.indexOf("<defs><style>")).toBeLessThan(out.indexOf("<rect"));
    expect(out).toContain("33266");
  });

  it("leaves the on-screen poster untouched", () => {
    const svg = make();
    serializePoster(svg, "");
    expect(svg.getAttribute("width")).toBeNull();
    expect(svg.querySelector("defs")).toBeNull();
  });
});

describe("assertSelfContained", () => {
  it("rejects anything that would reach the network or taint a canvas", () => {
    expect(() => assertSelfContained("<svg><foreignObject/></svg>")).toThrow(SelfContainedError);
    expect(() => assertSelfContained('<svg><image href="https://x.test/a.png"/></svg>')).toThrow(
      SelfContainedError,
    );
    expect(() => assertSelfContained("<style>@import 'x.css';</style>")).toThrow(
      SelfContainedError,
    );
    expect(() => assertSelfContained("<style>src:url(https://x.test/f.woff2)</style>")).toThrow(
      SelfContainedError,
    );
  });

  it("accepts data URLs and fragment references", () => {
    expect(() =>
      assertSelfContained(
        '<svg><style>src:url(data:font/woff2;base64,AA==)</style><use href="#a"/></svg>',
      ),
    ).not.toThrow();
  });
});

describe("pngDimensions", () => {
  it("reads width and height from the IHDR chunk", () => {
    const bytes = new Uint8Array(24);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 3600);
    view.setUint32(20, 4800);
    expect(pngDimensions(bytes)).toEqual({ width: 3600, height: 4800 });
  });

  it("returns null for non-PNG data", () => {
    expect(pngDimensions(new Uint8Array(24))).toBeNull();
  });
});

describe("naming and messages", () => {
  it("builds filenames from the title and style", () => {
    expect(exportFileName("Boston Marathon", "bib", "png")).toBe("splits-boston-marathon-bib.png");
    expect(exportFileName("Zürich · Apr 20, 2026", "swiss", "svg")).toBe(
      "splits-zurich-apr-20-2026-swiss.svg",
    );
    expect(exportFileName("", "survey", "png")).toBe("splits-run-survey.png");
  });

  it("detects iPhone, iPad and iPadOS-as-Mac", () => {
    const nav = (userAgent: string, platform = "", maxTouchPoints = 0) => ({
      userAgent,
      platform,
      maxTouchPoints,
    });
    expect(isIOS(nav("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"))).toBe(true);
    expect(isIOS(nav("Mozilla/5.0 (Macintosh)", "MacIntel", 5))).toBe(true);
    expect(isIOS(nav("Mozilla/5.0 (Macintosh)", "MacIntel", 0))).toBe(false);
  });

  it("writes printer-literal failure lines", () => {
    const spec = fontsFor("bib")[0];
    if (!spec) throw new Error("no font spec");
    expect(exportErrorMessage(new FontEmbedError(spec))).toBe(
      "Font failed to load — export cancelled",
    );
    expect(
      exportErrorMessage(new ExportError("memory", "Not enough memory to encode the PNG.")),
    ).toBe("Not enough memory to encode the PNG. Export cancelled.");
  });
});

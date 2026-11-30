import antonLatin from "@fontsource/anton/files/anton-latin-400-normal.woff2?url";
import antonLatinExt from "@fontsource/anton/files/anton-latin-ext-400-normal.woff2?url";
import plex400 from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url";
import plex400Ext from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-400-normal.woff2?url";
import plex500 from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url";
import plex500Ext from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-500-normal.woff2?url";
import grotesk400 from "@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-400-normal.woff2?url";
import grotesk400Ext from "@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-ext-400-normal.woff2?url";
import grotesk700 from "@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-700-normal.woff2?url";
import grotesk700Ext from "@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-ext-700-normal.woff2?url";
import serifItalic from "@fontsource/source-serif-4/files/source-serif-4-latin-400-italic.woff2?url";
import serifItalicExt from "@fontsource/source-serif-4/files/source-serif-4-latin-ext-400-italic.woff2?url";
import type { PosterStyleId } from "../types";

/** Unicode ranges Fontsource uses for its latin and latin-ext subsets. */
const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

export type FontSpec = {
  family: string;
  weight: number;
  style: "normal" | "italic";
  url: string;
  unicodeRange: string;
};

const face = (
  family: string,
  weight: number,
  style: "normal" | "italic",
  latin: string,
  latinExt: string,
): FontSpec[] => [
  { family, weight, style, url: latin, unicodeRange: LATIN },
  { family, weight, style, url: latinExt, unicodeRange: LATIN_EXT },
];

const MONO = [
  ...face("IBM Plex Mono", 400, "normal", plex400, plex400Ext),
  ...face("IBM Plex Mono", 500, "normal", plex500, plex500Ext),
];

/** Exactly the faces each poster uses — nothing more gets embedded. */
const BY_STYLE: Record<PosterStyleId, FontSpec[]> = {
  bib: [...face("Anton", 400, "normal", antonLatin, antonLatinExt), ...MONO],
  survey: [...face("Source Serif 4", 400, "italic", serifItalic, serifItalicExt), ...MONO],
  swiss: [
    ...face("Schibsted Grotesk", 400, "normal", grotesk400, grotesk400Ext),
    ...face("Schibsted Grotesk", 700, "normal", grotesk700, grotesk700Ext),
    ...MONO,
  ],
};

export function fontsFor(style: PosterStyleId): FontSpec[] {
  return BY_STYLE[style];
}

/** ArrayBuffer → base64, in chunks so large fonts never overflow the call stack. */
export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export class FontEmbedError extends Error {
  constructor(readonly spec: FontSpec) {
    super(`Could not load ${spec.family} ${spec.weight} ${spec.style}`);
    this.name = "FontEmbedError";
  }
}

/** Fetch every face and return @font-face rules with the fonts inlined as data URLs. */
export async function embeddedFontCss(
  specs: readonly FontSpec[],
  fetchFn: (url: string) => Promise<Response> = (u) => fetch(u),
): Promise<string> {
  const rules = await Promise.all(
    specs.map(async (spec) => {
      let data = "";
      try {
        const res = await fetchFn(spec.url);
        if (res.ok) data = toBase64(await res.arrayBuffer());
      } catch {
        // fall through to the empty check
      }
      if (!data) throw new FontEmbedError(spec);
      return (
        `@font-face{font-family:"${spec.family}";font-style:${spec.style};` +
        `font-weight:${spec.weight};unicode-range:${spec.unicodeRange};` +
        `src:url(data:font/woff2;base64,${data}) format("woff2");}`
      );
    }),
  );
  return rules.join("\n");
}

/**
 * Make sure the screen copies of these faces are loaded too (document.fonts),
 * so layout and rasterization agree. Resolves false if any face fails to load.
 */
export async function screenFontsReady(specs: readonly FontSpec[]): Promise<boolean> {
  await document.fonts.ready;
  const unique = new Map(specs.map((s) => [`${s.style} ${s.weight} 16px "${s.family}"`, s]));
  const results = await Promise.all(
    [...unique.keys()].map((q) => document.fonts.load(q).then((faces) => faces.length > 0)),
  );
  return results.every(Boolean);
}

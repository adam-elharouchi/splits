import type { PosterStyleId } from "../types";
import { embeddedFontCss, FontEmbedError, fontsFor, screenFontsReady } from "./fonts";
import { ExportError, PNG_SIZE, rasterize } from "./png";
import { SelfContainedError, serializePoster } from "./svg";

/** "Boston Marathon" + bib → "splits-boston-marathon-bib.png". */
export function exportFileName(title: string, style: PosterStyleId, ext: "png" | "svg"): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `splits-${slug || "run"}-${style}.${ext}`;
}

export class FontsNotReadyError extends Error {
  constructor() {
    super("Fonts are not loaded on this page");
    this.name = "FontsNotReadyError";
  }
}

/** Standalone SVG with this style's fonts embedded. */
export async function posterSvgFile(svg: SVGSVGElement, style: PosterStyleId): Promise<string> {
  const specs = fontsFor(style);
  if (!(await screenFontsReady(specs))) throw new FontsNotReadyError();
  return serializePoster(svg, await embeddedFontCss(specs));
}

export async function posterPng(svgFile: string): Promise<Blob> {
  return rasterize(svgFile, "#ffffff", PNG_SIZE);
}

/** Printer-literal status line for a failed export. */
export function exportErrorMessage(e: unknown): string {
  if (e instanceof FontEmbedError || e instanceof FontsNotReadyError) {
    return "Font failed to load — export cancelled";
  }
  if (e instanceof ExportError) return `${e.message} Export cancelled.`;
  if (e instanceof SelfContainedError) return "Poster has external references — export cancelled";
  return "Export failed — try again";
}

/** Save a blob through a temporary link. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Small PNG of the poster (data URL) for the My posters shelf. */
export async function posterThumb(svg: SVGSVGElement, style: PosterStyleId): Promise<string> {
  const file = await posterSvgFile(svg, style);
  const blob = await rasterize(file, "#ffffff", { width: 240, height: 320 });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Print size of the poster: viewBox 1200 × 1600 at 100 units per inch. */
export const PRINT_SIZE = { width: "12in", height: "16in" };

export class SelfContainedError extends Error {
  constructor(reason: string) {
    super(`Exported SVG is not self-contained: ${reason}`);
    this.name = "SelfContainedError";
  }
}

/**
 * Anything that would make the file depend on the network, or taint a canvas
 * when rasterized: foreignObject, external hrefs, external CSS urls.
 */
export function assertSelfContained(svg: string): void {
  if (/<foreignObject/i.test(svg)) throw new SelfContainedError("foreignObject");
  if (/\b(?:xlink:)?href\s*=\s*["'](?!#|data:)/i.test(svg))
    throw new SelfContainedError("external href");
  if (/url\(\s*["']?(?!data:|#)/i.test(svg)) throw new SelfContainedError("external url()");
  if (/@import/i.test(svg)) throw new SelfContainedError("@import");
}

/**
 * Serialize the on-screen poster as a standalone print file: a clone of the SVG
 * with print dimensions and the fonts embedded in <defs><style>.
 */
export function serializePoster(svg: SVGSVGElement, fontCss: string): string {
  const clone = svg.cloneNode(true);
  if (!(clone instanceof SVGSVGElement)) throw new Error("Poster is not an <svg> element");
  // editing hooks never leave the app
  clone.querySelectorAll("[data-block]").forEach((el) => el.removeAttribute("data-block"));
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("width", PRINT_SIZE.width);
  clone.setAttribute("height", PRINT_SIZE.height);
  const doc = clone.ownerDocument;
  const defs = doc.createElementNS(SVG_NS, "defs");
  const style = doc.createElementNS(SVG_NS, "style");
  style.textContent = fontCss;
  defs.appendChild(style);
  clone.insertBefore(defs, clone.firstChild);
  const markup = new XMLSerializer().serializeToString(clone);
  const out = `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
  assertSelfContained(out);
  return out;
}

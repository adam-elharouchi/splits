/** 12 × 16 in at 300 dpi. */
export const PNG_SIZE = { width: 3600, height: 4800 };

export type ExportErrorCode = "decode" | "canvas-limit" | "tainted" | "memory";

export class ExportError extends Error {
  constructor(
    readonly code: ExportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ExportError";
  }
}

/** iPhone/iPad (including iPadOS reporting as a Mac): canvas limits make 17 MP exports fail. */
export function isIOS(nav: Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">): boolean {
  return (
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
  );
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Draw a self-contained SVG onto a canvas at print resolution and encode a PNG.
 * Each failure mode surfaces as a typed ExportError.
 */
export async function rasterize(
  svg: string,
  background: string,
  size: { width: number; height: number } = PNG_SIZE,
): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new ExportError("decode", "The browser could not read the poster SVG.");
    }
    // Let embedded fonts inside the SVG image finish before the first draw (Safari).
    await nextFrame();
    await nextFrame();

    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width !== size.width || canvas.height !== size.height) {
      throw new ExportError(
        "canvas-limit",
        `This browser can't make a ${size.width} × ${size.height} canvas.`,
      );
    }
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(img, 0, 0, size.width, size.height);

    const blob = await new Promise<Blob | null>((resolve, reject) => {
      try {
        canvas.toBlob(resolve, "image/png");
      } catch (e) {
        reject(e);
      }
    }).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "SecurityError") {
        throw new ExportError("tainted", "The browser blocked reading the canvas.");
      }
      throw e;
    });
    if (!blob) throw new ExportError("memory", "Not enough memory to encode the PNG.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Width and height from a PNG's IHDR chunk, or null if it isn't a PNG. */
export function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

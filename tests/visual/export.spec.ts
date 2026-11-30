import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { pngDimensions } from "../../src/lib/export/png";

/**
 * Export checks: the SVG embeds its fonts and opens standalone with them; the
 * PNG is exactly 3600 × 4800. Files land in screenshots/ for a visual check.
 */
const FAMILIES = {
  bib: ["Anton", "IBM Plex Mono"],
  survey: ["Source Serif 4", "IBM Plex Mono"],
  swiss: ["Schibsted Grotesk", "IBM Plex Mono"],
} as const;

async function loadBoston(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({ json: { address: { suburb: "Back Bay", city: "Boston" } } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /try the boston marathon/i }).click();
  await expect(page.getByText(/from OpenStreetMap/)).toBeVisible({ timeout: 20_000 });
}

for (const style of ["bib", "survey", "swiss"] as const) {
  test(`export ${style}`, async ({ page, browser }, info) => {
    test.setTimeout(90_000);
    await loadBoston(page);
    await page.getByRole("radio", { name: new RegExp(style, "i") }).check();

    // SVG
    const [svgDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export SVG" }).click(),
    ]);
    expect(svgDownload.suggestedFilename()).toBe(`splits-boston-marathon-${style}.svg`);
    const svgPath = info.outputPath(`${style}.svg`);
    await svgDownload.saveAs(svgPath);
    const svg = readFileSync(svgPath, "utf8");
    expect(svg).toContain('width="12in"');
    expect(svg).toContain('height="16in"');
    for (const family of FAMILIES[style]) expect(svg).toContain(`font-family:"${family}"`);
    expect(svg).toContain("data:font/woff2;base64,");
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    await expect(page.getByText(`Saved splits-boston-marathon-${style}.svg`)).toBeVisible();

    // The SVG opens on its own, with no network, and its embedded fonts load.
    const standalone = await browser.newPage({ viewport: { width: 600, height: 800 } });
    await standalone.route(/^https?:/, (r) => r.abort());
    await standalone.goto(pathToFileURL(svgPath).href);
    for (const family of FAMILIES[style]) {
      const query = `${family === "Source Serif 4" ? "italic " : ""}16px "${family}"`;
      await standalone.waitForFunction((q) => document.fonts.check(q), query, { timeout: 10_000 });
    }
    await standalone.screenshot({ path: `screenshots/export-${style}-svg.png` });
    await standalone.close();

    // PNG
    const [pngDownload] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      page.getByRole("button", { name: /Export PNG/ }).click(),
    ]);
    expect(pngDownload.suggestedFilename()).toBe(`splits-boston-marathon-${style}.png`);
    const pngPath = `screenshots/export-${style}.png`;
    await pngDownload.saveAs(pngPath);
    expect(pngDimensions(new Uint8Array(readFileSync(pngPath)))).toEqual({
      width: 3600,
      height: 4800,
    });
    await expect(page.getByText(/Saved .*· 3600 × 4800/)).toBeVisible();
  });
}

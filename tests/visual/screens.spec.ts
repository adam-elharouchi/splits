import { expect, test, type Page } from "@playwright/test";
import nominatimStub from "./nominatim-stub.json" with { type: "json" };

/**
 * Screenshot loop: screenshots/{390,768,1440}-{empty,poster-bib,poster-survey,poster-swiss}.png
 * Nominatim is stubbed so shots are deterministic and never hit OSM.
 */
const WIDTHS = [
  { w: 390, h: 844 },
  { w: 768, h: 1024 },
  { w: 1440, h: 900 },
];

const FAMILIES = ["Schibsted Grotesk", "IBM Plex Mono", "Anton"];

async function open(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.route("**/nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({ json: nominatimStub }),
  );
  await page.goto("/");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function assertFonts(page: Page) {
  const loaded = await page.evaluate(
    (families) => families.map((f) => [f, document.fonts.check(`16px "${f}"`)] as const),
    FAMILIES,
  );
  for (const [family, ok] of loaded) expect(ok, `${family} loaded`).toBe(true);
}

for (const { w, h } of WIDTHS) {
  test(`${w} empty`, async ({ page }) => {
    await open(page, w, h);
    await expect(page.getByText("Drop GPX —")).toBeVisible();
    await page.screenshot({ path: `screenshots/${w}-empty.png`, fullPage: true });
  });

  test(`${w} poster-bib`, async ({ page }) => {
    await open(page, w, h);
    await page.getByRole("button", { name: /try the boston marathon/i }).click();
    await expect(page.getByRole("img", { name: /race bib poster/i })).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await assertFonts(page);
    await page.screenshot({ path: `screenshots/${w}-poster-bib.png`, fullPage: true });
  });

  test.skip(`${w} poster-survey`, () => {
    // Survey poster lands in session 4.
  });

  test.skip(`${w} poster-swiss`, () => {
    // Swiss poster lands in session 4.
  });
}

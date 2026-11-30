import { expect, test, type Page } from "@playwright/test";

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

/** Towns along the Boston course by longitude, standing in for Nominatim. */
const TOWNS: [number, string][] = [
  [-71.48, "Hopkinton"],
  [-71.44, "Ashland"],
  [-71.37, "Framingham"],
  [-71.31, "Natick"],
  [-71.25, "Wellesley"],
  [-71.165, "Newton"],
  [-71.12, "Brookline"],
  [180, "Back Bay"],
];

async function open(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.route("**/nominatim.openstreetmap.org/**", (route) => {
    const lon = Number(new URL(route.request().url()).searchParams.get("lon"));
    const town = TOWNS.find(([max]) => lon < max)?.[1] ?? "Boston";
    return route.fulfill({ json: { address: { suburb: town, city: "Boston" } } });
  });
  await page.goto("/");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/** Place lookups are rate-limited to 1/s, so 8 take ~8 s; wait for the panel to report them. */
async function waitForPlaces(page: Page) {
  await expect(page.getByText(/from OpenStreetMap/)).toBeVisible({ timeout: 20_000 });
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
    await waitForPlaces(page);
    await assertFonts(page);
    await page.screenshot({ path: `screenshots/${w}-poster-bib.png`, fullPage: true });
  });

  for (const style of ["survey", "swiss"] as const) {
    test(`${w} poster-${style}`, async ({ page }) => {
      await open(page, w, h);
      await page.getByRole("button", { name: /try the boston marathon/i }).click();
      await expect(page.getByRole("img", { name: /race bib poster/i })).toBeVisible();
      await waitForPlaces(page);
      await page.getByRole("radio", { name: new RegExp(style, "i") }).check();
      await expect(
        page.getByRole("img", { name: new RegExp(`${style} .*poster`, "i") }),
      ).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await assertFonts(page);
      if (style === "survey") {
        // loads lazily once the title renders; wait for it rather than forcing a load
        await page.waitForFunction(
          () => document.fonts.check('italic 16px "Source Serif 4"'),
          null,
          {
            timeout: 5000,
          },
        );
      }
      await page.screenshot({ path: `screenshots/${w}-poster-${style}.png`, fullPage: true });
    });
  }
}

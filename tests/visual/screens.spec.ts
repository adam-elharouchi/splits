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

for (const { w, h } of WIDTHS.filter((v) => v.w !== 768)) {
  test(`${w} poster-custom`, async ({ page }) => {
    await open(page, w, h);
    await page.getByRole("button", { name: /try the boston marathon/i }).click();
    await waitForPlaces(page);
    await page.getByRole("radio", { name: /swiss/i }).check();
    await page.getByRole("button", { name: /^Inverse$/ }).click();
    await page.getByRole("checkbox", { name: "Elevation gain" }).check();
    await page.getByRole("checkbox", { name: "Fastest split" }).check();
    await page.getByRole("checkbox", { name: "Slowest split" }).check();

    // drag the big numeral down; it snaps to the grid and stays inside the margin
    const numeral = page.locator('.sheet [data-block="numeral"]');
    await numeral.scrollIntoViewIfNeeded();
    const box = await numeral.boundingBox();
    if (!box) throw new Error("numeral not rendered");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 + 40, { steps: 5 });
    await page.mouse.up();
    await expect(numeral).toHaveAttribute("transform", /translate\(\d+ \d+\)/);

    await page.screenshot({ path: `screenshots/${w}-poster-custom.png`, fullPage: true });

    // remembered on this device after a reload
    await page.reload();
    await page.getByRole("button", { name: /try the boston marathon/i }).click();
    await page.getByRole("radio", { name: /swiss/i }).check();
    await expect(page.getByRole("button", { name: /^Inverse$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator('.sheet [data-block="numeral"]')).toHaveAttribute(
      "transform",
      /translate/,
    );
  });
}

for (const { w, h } of WIDTHS.filter((v) => v.w !== 768)) {
  test(`${w} wall + replay`, async ({ page }) => {
    await open(page, w, h);
    await page.getByRole("button", { name: /try the boston marathon/i }).click();
    await waitForPlaces(page);

    await page.getByRole("tab", { name: "Wall" }).click();
    await page.getByRole("radio", { name: "24×32" }).check();
    await expect(page.getByText(/poster 24 × 32 in · PNG prints at 150 dpi/)).toBeVisible();
    await expect(page.getByRole("img", { name: /24 by 32 inches/ })).toBeVisible();
    await page.screenshot({ path: `screenshots/${w}-wall.png`, fullPage: true });

    await page.getByRole("tab", { name: "Replay" }).click();
    const replay = page.getByRole("img", { name: /^Replay of Boston Marathon/ });
    await expect(replay).toHaveAttribute("aria-label", /0\.3 of 26\.2 mi/);
    await page.getByRole("button", { name: "Play replay" }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Pause" }).click();
    const label = (await replay.getAttribute("aria-label")) ?? "";
    const done = Number(/: ([\d.]+) of/.exec(label)?.[1] ?? "0");
    expect(done).toBeGreaterThan(0.3);
    await page.getByLabel("Position").fill("600");
    await expect(replay).toHaveAttribute("aria-label", /race clock 2:/);
    await page.screenshot({ path: `screenshots/${w}-replay.png`, fullPage: true });
  });
}

test("my posters: save, survive a reload, reopen, delete", async ({ page }) => {
  await open(page, 1440, 900);
  await page.getByRole("button", { name: /try the boston marathon/i }).click();
  await waitForPlaces(page);
  await page.getByRole("radio", { name: /swiss/i }).check();
  await page.getByRole("button", { name: /^Mint$/ }).click();
  await page.getByRole("button", { name: "Save to My posters" }).click();
  await expect(page.getByText("Saved to My posters")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update saved poster" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Open Boston Marathon" })).toBeVisible();
  await page.getByRole("button", { name: "Open Boston Marathon" }).click();
  await expect(page.getByRole("img", { name: /^Swiss poster: Boston Marathon/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mint$/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel("Trim start/end")).toBeDisabled();
  // units still switch on a saved poster
  await page.getByRole("radio", { name: /km/i }).check();
  await expect(page.getByRole("img", { name: /42\.2 km/ })).toBeVisible();
  await page.screenshot({ path: "screenshots/1440-library.png", fullPage: true });

  await page.getByRole("button", { name: "Delete Boston Marathon" }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByText("Saved posters appear here.")).toBeVisible();
});

test("wall controls stay reachable on a short desktop screen", async ({ page }) => {
  await open(page, 1280, 720);
  await page.getByRole("button", { name: /try the boston marathon/i }).click();
  await page.getByRole("tab", { name: "Wall" }).click();
  await page.getByRole("radio", { name: "Oak" }).check();
  await page.getByRole("radio", { name: "Charcoal" }).check();
  await expect(page.getByRole("radio", { name: "Oak" })).toBeChecked();
});

test("blocks resize by handle and slider; the title is editable", async ({ page }) => {
  await open(page, 1440, 900);
  await page.getByRole("button", { name: /try the boston marathon/i }).click();
  await waitForPlaces(page);
  await page.getByRole("radio", { name: /swiss/i }).check();

  const map = page.locator('.sheet [data-block="map"]');
  const box = await map.boundingBox();
  if (!box) throw new Error("map not rendered");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText("Selected · map")).toBeVisible();

  // pull the corner handle inward: the map shrinks
  const handle = page.locator(".block-select__handle");
  const h = await handle.boundingBox();
  if (!h) throw new Error("no resize handle");
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x - box.width * 0.2, h.y - box.height * 0.2, { steps: 6 });
  await page.mouse.up();
  await expect(map).toHaveAttribute("transform", /scale\(0\.\d+\)/);

  // keyboard-friendly path: the size slider and nudge buttons
  await page.getByLabel("Selected · map").fill("120");
  await expect(map).toHaveAttribute("transform", /scale\(1\.2\)/);
  await page.getByRole("button", { name: "Move map right" }).click();
  await page.getByRole("button", { name: "Reset block" }).click();
  await expect(map).not.toHaveAttribute("transform", /.+/);

  await page.getByRole("textbox", { name: "Title" }).fill("My first Boston");
  await expect(page.getByRole("img", { name: /^Swiss poster: My first Boston/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Title" }).fill("");
  await expect(page.getByRole("img", { name: /^Swiss poster: Boston Marathon/ })).toBeVisible();

  // the pace legend prints in the footer
  await expect(page.locator(".sheet svg")).toContainText("LINE WEIGHT = PACE");
});

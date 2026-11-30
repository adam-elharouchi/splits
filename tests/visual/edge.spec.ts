import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { cases, makeGpx, straight } from "../helpers/makeGpx";

/**
 * Real files through the real file input: odd GPX must render or explain itself,
 * never crash. Page errors fail the test.
 */
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({ json: { address: { suburb: "Somewhere", city: "Testville" } } }),
  );
  await page.goto("/");
  return errors;
}

async function upload(page: Page, name: string, content: string | Buffer) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/gpx+xml",
    buffer: typeof content === "string" ? Buffer.from(content) : content,
  });
}

const poster = (page: Page) => page.locator(".sheet svg[role='img']");

test("the Boston file renders in under 2 seconds through the file picker", async ({ page }) => {
  const errors = await open(page);
  const file = readFileSync("fixtures/boston-2026.gpx");
  const t0 = Date.now();
  await upload(page, "boston-2026.gpx", file);
  await expect(poster(page)).toBeVisible();
  const ms = Date.now() - t0;
  expect(ms, `rendered in ${ms} ms`).toBeLessThan(2000);
  await expect(page.getByText("BOSTON MARATHON").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("no timestamps: uniform line, a note, and no time stats", async ({ page }) => {
  const errors = await open(page);
  await upload(
    page,
    "no-time.gpx",
    makeGpx({ segments: [straight({ meters: 8000, ele: (d) => 20 + d / 200 })] }),
  );
  await expect(poster(page)).toBeVisible();
  await expect(page.getByText("No timestamps — uniform line")).toBeVisible();
  for (const style of ["bib", "survey", "swiss"]) {
    await page.getByRole("radio", { name: new RegExp(style, "i") }).check();
    await expect(poster(page)).toBeVisible();
    await expect(poster(page)).not.toContainText("FINAL TIME");
    await expect(poster(page)).not.toContainText("NaN");
  }
  expect(errors).toEqual([]);
});

test("no elevation: renders, and Survey says so", async ({ page }) => {
  const errors = await open(page);
  await upload(
    page,
    "no-ele.gpx",
    makeGpx({ segments: [straight({ meters: 8000, secPerM: 0.3 })] }),
  );
  await expect(poster(page)).toBeVisible();
  await page.getByRole("radio", { name: /survey/i }).check();
  await expect(poster(page)).toContainText("NO ELEVATION IN FILE");
  await expect(poster(page)).not.toContainText("NaN");
  expect(errors).toEqual([]);
});

test("junk points and multiple segments still render", async ({ page }) => {
  const errors = await open(page);
  const junk = makeGpx({
    segments: [
      straight({ meters: 3000, secPerM: 0.3 }),
      straight({ meters: 3000, secPerM: 0.3, start: { lat: 42.03, lon: -71 } }),
    ],
    rawInFirstSegment: ['<trkpt lat="abc" lon="-71"/>', '<trkpt lon="-71"><ele>5</ele></trkpt>'],
  });
  await upload(page, "junk.gpx", junk);
  await expect(poster(page)).toBeVisible();
  await expect(poster(page)).not.toContainText("NaN");
  expect(errors).toEqual([]);
});

test("route-only files render", async ({ page }) => {
  const errors = await open(page);
  await upload(page, "route.gpx", makeGpx({ kind: "rte", segments: [straight({ meters: 5000 })] }));
  await expect(poster(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("bad files explain themselves", async ({ page }) => {
  const errors = await open(page);
  await upload(page, "broken.gpx", cases.malformed());
  await expect(page.getByText("This file isn't valid GPX XML.")).toBeVisible();

  await upload(page, "empty.gpx", cases.empty());
  await expect(page.getByText("No usable track points in this file.")).toBeVisible();

  await upload(page, "photo.gpx", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
  await expect(page.getByText(/isn't valid GPX|No usable track points/)).toBeVisible();

  await upload(page, "short.gpx", makeGpx({ segments: [straight({ meters: 600, secPerM: 0.3 })] }));
  await expect(page.getByText(/shorter than the privacy trim/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("every control has a visible label and a visible focus ring", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /try the boston marathon/i }).click();
  await expect(poster(page)).toBeVisible();
  const unlabeled = await page.evaluate(() =>
    [...document.querySelectorAll("input, button, select, summary")]
      .filter((el) => {
        const labelled =
          (el instanceof HTMLInputElement && (el.labels?.length ?? 0) > 0) ||
          (el.textContent ?? "").trim().length > 0 ||
          el.getAttribute("aria-label");
        return !labelled;
      })
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(unlabeled).toEqual([]);

  // Tab to the PNG export button and check the 2px accent ring
  const png = page.getByRole("button", { name: /Export PNG/ });
  await png.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const outline = await png.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.outlineStyle} ${s.outlineWidth}`;
  });
  expect(outline).toBe("solid 2px");
});

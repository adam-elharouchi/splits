# Splits — CLAUDE.md

## Purpose

Splits turns a GPX file from a run into a print-quality generative poster. The run's own data drives the design:

- **Pace → line weight.** The route stroke gets heavier where the runner slowed.
- **Elevation → type size.** Mile/km markers grow on climbs, scaled by that split's elevation gain.
- **Place → labels.** Neighborhood names along the route come from OpenStreetMap reverse geocoding.

Everything runs client-side. No accounts, no backend, no stored user data (design preferences and the geocode cache stay in the browser's localStorage).

Demo moment (under 60 seconds): drop `fixtures/boston-2026.gpx`, see the Boston Marathon render as a poster, switch between 3 styles, export a 300 dpi PNG.

Portfolio line: "I built a generative design engine that maps performance data onto visual weight."

---

## Tech stack (pin these exact versions)

| Package                         | Version          | Role                                                                                 |
| ------------------------------- | ---------------- | ------------------------------------------------------------------------------------ |
| Node                            | 22 LTS           | Runtime                                                                              |
| vite                            | 8.4.0            | Dev server and build                                                                 |
| @vitejs/plugin-react            | 6.3.0            | React plugin                                                                         |
| react / react-dom               | 19.3.1           | UI                                                                                   |
| typescript                      | 6.0.3            | Types. Do NOT upgrade to 7.x: typescript-eslint 8.74 supports `<6.1.0` only          |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0  | Types                                                                                |
| d3-geo / @types/d3-geo          | 3.1.2 / 3.1.1    | Map projection (Mercator fitted to route bounds)                                     |
| d3-shape / @types/d3-shape      | 3.2.1 / 3.2.0    | Curves for route segments and elevation profile                                      |
| vitest                          | 5.1.2            | Unit tests                                                                           |
| @playwright/test                | 1.65.1           | Screenshot loop and smoke test                                                       |
| eslint / @eslint/js             | 10.16.0 / 10.0.1 | Lint                                                                                 |
| typescript-eslint               | 8.74.0           | TS lint rules                                                                        |
| eslint-plugin-react-hooks       | 7.1.1            | Hooks rules                                                                          |
| globals                         | 17.14.0          | ESLint globals                                                                       |
| happy-dom                       | 21.0.4           | Dev only: `DOMParser` for parse tests in vitest (`// @vitest-environment happy-dom`) |
| prettier                        | 3.10.1           | Formatting                                                                           |
| @fontsource/schibsted-grotesk   | 5.3.0            | Shell UI + Swiss poster                                                              |
| @fontsource/ibm-plex-mono       | 5.3.0            | Labels, numbers, all posters                                                         |
| @fontsource/anton               | 5.3.0            | Bib poster numerals                                                                  |
| @fontsource/source-serif-4      | 5.3.1            | Survey poster place names                                                            |

No CSS framework. No Tailwind, no component library, no icon library. Styling is plain CSS that uses only the custom properties in `src/styles/tokens.css`.

GPX parsing uses the browser's native `DOMParser`. Do not add a GPX library.

---

## Folder structure

```
splits/
├── CLAUDE.md
├── README.md
├── index.html
├── package.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── tsconfig.json
├── eslint.config.js
├── .prettierrc
├── fixtures/
│   ├── boston-2026.gpx          # real run exported from Strava (Adam supplies)
│   └── README.md                # what each fixture is for
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css           # the ONLY place raw colors, sizes, fonts live
│   │   └── base.css             # resets + element defaults using tokens
│   ├── lib/
│   │   ├── gpx/
│   │   │   ├── parse.ts         # GPX XML → TrackPoint[] (handles trk/trkseg/trkpt, rte/rtept)
│   │   │   ├── metrics.ts       # haversine distance, pace, splits, elevation gain per split
│   │   │   ├── smooth.ts        # rolling median on pace + elevation, percentile clamping
│   │   │   └── trim.ts          # privacy trim of start/end distance
│   │   ├── geo/
│   │   │   └── project.ts       # fit route to poster frame with d3-geo
│   │   ├── geocode/
│   │   │   └── nominatim.ts     # rate-limited, cached reverse geocoding
│   │   └── export/
│   │       ├── fonts.ts         # load woff2 → base64 @font-face for embedding
│   │       ├── svg.ts           # serialize poster SVG with embedded fonts
│   │       └── png.ts           # SVG → canvas at 300 dpi → PNG blob
│   ├── posters/
│   │   ├── types.ts             # PosterProps, PosterStyle contract
│   │   ├── Bib.tsx
│   │   ├── Survey.tsx
│   │   └── Swiss.tsx
│   └── components/
│       ├── ProofTable.tsx       # the app shell: poster on a print-proofing table
│       ├── Dropzone.tsx
│       ├── StylePicker.tsx
│       ├── TrimControl.tsx
│       ├── UnitToggle.tsx
│       └── ExportBar.tsx
├── tests/
│   ├── unit/                    # vitest: parse, metrics, smooth, trim, project, geocode cache
│   ├── helpers/makeGpx.ts       # builds synthetic GPX strings for exact-math tests
│   └── visual/screens.spec.ts   # playwright: screenshots at 390 / 768 / 1440
└── screenshots/                 # gitignored output of `npm run shots`
```

Additions beyond the tree above: `src/lib/{types,format,scale,splits,pipeline,races,title}.ts`, `src/lib/geo/{segments,labels}.ts`, `src/styles/shell.css` (layout classes, tokens only), `src/components/{CropMarks,ProofSpec}.tsx`, `scripts/check-banned.mjs` (design-rule check, part of `npm run lint`), `render.yaml`, `.nvmrc`.

---

## Commands

```bash
npm install                         # install
npx playwright install chromium     # once, for the screenshot loop
npm run dev                         # vite dev server on http://localhost:5173
npm test                            # vitest run (unit)
npm run test:watch                  # vitest watch
npm run typecheck                   # tsc --noEmit
npm run lint                        # eslint . && prettier --check .
npm run format                      # prettier --write .
npm run shots                       # playwright test tests/visual → screenshots/*.png
npm run build                       # tsc -b && vite build → dist/
npm run preview                     # serve dist/ locally
```

Deploy (now): GitHub Pages via `.github/workflows/pages.yml` on every push to `main` (runs typecheck, lint and tests, then `npm run build -- --base=/splits/`). Live at https://adam-elharouchi.github.io/splits/. Deploy (later): Render static site from `render.yaml` (build `npm ci && npm run build`, publish `dist`, `NODE_VERSION=22`, served at root, so no base flag). Repo: https://github.com/adam-elharouchi/splits (public).

---

## Domain model

```ts
type TrackPoint = {
  lat: number;
  lon: number;
  ele: number | null; // meters
  time: Date | null;
  dist: number; // cumulative meters from first kept point
};

type Split = {
  index: number; // 1-based mile or km
  distance: number; // meters (last split may be partial)
  seconds: number | null;
  paceSecPerUnit: number | null;
  gain: number; // meters of positive elevation change
};

type PosterProps = {
  points: TrackPoint[]; // already trimmed and smoothed
  splits: Split[];
  units: "mi" | "km";
  title: string; // user-editable; default per "Decisions" below
  labels: { lat: number; lon: number; name: string }[];
  paceNorm: number[] | null; // per point, p5–p95 clamped, 0–1 (1 = slowest); null without time
  markers: { index: number; lat: number; lon: number; gain: number }[]; // split ends surviving the trim
  stats: {
    distanceM: number;
    movingSec: number | null;
    date: Date | null;
    hasTime: boolean;
    hasEle: boolean;
  };
};
```

### Data rules

- Parse `trkpt` across all `trkseg`. If the file has none, fall back to `rtept`. Gaps between segments are pauses: they add distance but no moving time.
- Drop points with missing or non-numeric lat/lon. Drop consecutive duplicates.
- Pace is computed over a rolling 30-second window, then clamped to the 5th–95th percentile before it's mapped to stroke width. A GPS spike must never produce a 40 px stroke.
- Elevation: rolling median over 7 points before computing gain. Ignore changes under 1 m (GPS noise).
- If the file has no `<time>`, pace is null: render a uniform stroke and show a mono note: "No timestamps — uniform line".
- If the file has no `<ele>`, gain is 0 and markers stay at base size.
- All math is pure functions in `src/lib`, with no React imports.

### Decisions (session 1, confirmed by Adam)

- **Stats come from the full run.** Distance, moving time, splits and marker positions use the untrimmed track. Rendered geometry, labels and exports use only trimmed points; markers inside the trim zones are dropped.
- **Marker growth is absolute.** `size = base + (max − base) · min(gain / G, 1)` with `G` = 40 m per mile / 25 m per km (`src/lib/scale.ts`). Flat runs stay near base size; Newton Hills (miles 16–21) peak. Tune `G` on the real Boston render.
- **Default title is the marathon's name** (e.g. "Boston Marathon"). Detected locally in `src/lib/races.ts`: total 41–43.5 km and finish within 1.5 km of a known race finish. Fallbacks: a non-generic GPX `<name>`, then `<city> · <date>`. Always user-editable.
- **Pace → stroke: 5 stepped widths (session 10).** After the p5–p95 clamp, each point's pace goes into a quintile (`quintileBuckets`, `src/lib/gpx/smooth.ts`; all-equal paces → the middle bucket). Widths per style, fastest → slowest: Bib 3/5/8/11/15, Survey 1.5/2.5/4/5.5/7, Swiss 2/4/6/9/12 viewBox units. A 15-point rolling median over the bucket sequence (`medianFilter`, `src/lib/geo/segments.ts`) keeps a step for a stretch instead of beading. Absorbing short runs into their neighbor is limited to 3 points, because longer absorption chains one width down the route. Each poster's footer prints a "LINE WEIGHT = PACE FAST ▬▬▬▬▬ SLOW" key (`src/posters/PaceLegend.tsx`), hidden when the file has no timestamps.
- **Marker label collisions (session 10).** `layoutMarkers` places each number off the route at the local stroke half-width + 4 units, then nudges it (up to 3 tries, alternating sides, stepping out) if its box comes within 4 units of another label or of the route stroke. Labels that still collide are clustered and every other one is hidden (the dot stays), but the first, the last and the largest-gain marker always show.
- **Editable title + resizable blocks (session 10).** A TITLE field overrides the automatic title (empty = automatic). Clicking a block selects it, hit-testing by bounding box. A dashed accent frame and a corner handle scale it about its center (0.5× up to the size that still fits the margin). The design panel offers the same as a size slider, nudge buttons and "Reset block", so it works without a pointer. Offsets store `s`, `ax` and `ay`. An unscaled block may always sit at its original spot, even when its design bleeds past the margin.
- **Headline distance is official for races.** When a run matches a known race, posters headline 26.2 mi / 42.2 km (`stats.officialM`, `headlineDistance()` in `src/lib/splits.ts`) and average pace uses it too; splits stay GPS, and the shell's PROOF panel also shows the GPS figure.
- **Bib number.** Optional `BIB NO.` field (digits, max 6, never stored). When set, the Bib poster's giant Anton numeral is the bib number and the distance moves into the red band (`26.2 MI · APR 20, 2026`); without one, the distance stays the numeral. The Boston fixture pre-fills Adam's bib, 33266.
- **Survey neatline fits the route.** Wide courses get a shorter map frame (min 560 units) and a full-width hachured profile above the title block, with map notes lower-left; tall courses keep the full frame with the profile beside the title block.
- **Place labels.** `src/lib/geocode/nominatim.ts` samples 8 points evenly along the TRIMMED route, rounds them to 3 decimals (cache key and request alike), runs requests one at a time ≥1 s apart, caches in memory and `localStorage` (`splits:geo:` prefix), and never throws except on abort. App looks labels up 600 ms after the poster renders and cancels on trim or file change. `layoutLabels` (`src/lib/geo/labels.ts`) places names beside the route, avoiding the line, split markers and each other, and skips any that don't fit. Styles: Bib mono 500 uppercase ink, Survey Source Serif italic, Swiss Grotesk 400. The screenshot loop stubs Nominatim by longitude with towns along the Boston course.
- **Export.** `src/lib/export/fonts.ts` lists exactly the faces each style uses (latin + latin-ext woff2 via `?url`) and inlines them as base64 `@font-face` with Fontsource's unicode ranges; any failed font cancels the export. `svg.ts` clones the live SVG, sets 12in × 16in, embeds the CSS in `<defs><style>` and rejects foreignObject/external refs. `png.ts` loads that SVG as an image, waits two frames, draws onto 3600 × 4800 and reports `decode`, `canvas-limit`, `tainted` or `memory`. PNG is disabled on iOS. `tests/visual/export.spec.ts` checks the downloads: fonts embedded, standalone SVG loads them offline, PNG IHDR is 3600 × 4800.
- **Customization (session 7, requested by Adam).** Each style has a `Design` (`src/lib/design.ts`): a palette (paper, ink, accent, route, muted) chosen from curated presets or custom color pickers; show/hide toggles for every element and every stat the run supports (distance, final/elapsed time, moving time, avg pace, elevation gain, highest point, fastest and slowest split, splits table, markers, place names, profile, graticule, Bib furniture); and per-block offsets. Blocks are `<g data-block>` groups dragged on the proof, snapped to 10 units and clamped inside the 80-unit margin; `data-block` is stripped on export, transforms stay. Designs persist in `localStorage` (`splits:design:v1`) only, never sent anywhere. This amends "no stored user data": design preferences stay on the device. The OSM attribution footer can't be hidden or moved. On screens under 1024 px the loaded proof is sticky at the top so changes stay visible.
- **Wordmark (session 9).** The product name is set as `SPL:TS` (Schibsted Grotesk 700, colon in `--accent`, `aria-label="Splits"`), in the masthead, tab title and the Bib footer. The repo, package and file names stay `splits`.
- **My posters (session 9).** Adam asked for accounts, then chose a local library instead: no sign-up, no server. `src/lib/library.ts` saves entries to IndexedDB (memory fallback): trimmed points, stats, labels, title, bib, design and splits/markers for both units, plus a 240 × 320 PNG thumbnail. Never the raw GPX or the untrimmed ends. Saved posters reopen with units switchable and the trim locked. Accounts, sync and a backend remain out of scope.
- **Wall preview (session 9).** The WALL view hangs the live poster on a 12 × 9 ft wall above an 84 in sofa at 12×16, 18×24, 24×32 or 30×40 in (all 3:4), with three wall colors and black/white/oak/no frame. The center hangs at 57 in, or 9 in above the sofa back if higher. It reports the PNG's effective dpi and suggests SVG below 150 dpi. Scene colors live in `tokens.css` (`--wall-*`, `--frame-*`, `--sofa*`, `--floor`).
- **Animated replay (session 9, the Boss Fight).** The REPLAY view (`src/posters/ReplaySheet.tsx` + `src/components/Replay.tsx`) draws the trimmed route on the race clock in 15/30/60 s, with distance, rolling 60 s pace, the current place and markers appearing as they're passed. Play/pause, a scrubber, distance fallback without timestamps; it never autoplays and honors reduced motion. Live only; it isn't part of export. Timeline math is in `src/lib/replay.ts`.
- **Hosting is GitHub Pages for now, Render later**, never Vercel.

### Privacy trim

- Default trim is 0.3 mi (≈480 m) from both the start and the end. The slider runs 0 to 1 mi, or 0 to 1.6 km.
- The trim is applied before rendering, export and geocoding. Untrimmed start/end coordinates never leave the browser.

### Reverse geocoding (Nominatim)

- Endpoint: `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=..&lon=..`
- Usage policy: max 1 request/second, max 8 lookups per poster, sampled evenly along the trimmed route.
- Cache results in memory, and in `localStorage` wrapped in try/catch, keyed by lat/lon rounded to 3 decimals.
- Use `address.suburb ?? address.neighbourhood ?? address.town ?? address.city`. Drop consecutive duplicate names.
- On failure, render the poster without labels. Geocoding must never block rendering.
- Every poster prints `© OpenStreetMap contributors` in its footer (ODbL attribution).

### Poster geometry

- Format: 12 × 16 in, portrait. SVG `viewBox="0 0 1200 1600"` (100 units per inch).
- PNG export: 3600 × 4800 px (300 dpi). That's 17.3 MP, inside desktop Chrome/Safari/Firefox canvas limits. iOS Safari export is not supported.
- Margins: 80 units minimum on every edge. The route is fitted into its style's map frame with `geoMercator().fitExtent`.

---

## Design system (read before writing any UI)

### The anchor

**App shell = a print-shop proofing table.** The poster is a proof lying on a warm-gray table. Controls look like press-sheet annotations: mono labels, hairline rules, crop marks, registration marks. Three adjectives: **precise, tactile, quiet.**

**Each poster style has its own anchor:**

| Style      | Anchor                                    | Fonts                                                            | Palette                                                                         | Signature details                                                                                                                                        |
| ---------- | ----------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bib**    | A paper race bib                          | Anton (numerals), IBM Plex Mono                                  | `#F4F1EA` paper, `#111111` ink, `#E2231A` race red                              | Huge bib number (the runner's, else total distance); 4 pin-hole circles at the corners; perforated tear-off strip at the bottom holding the splits table |
| **Survey** | A USGS topographic quadrangle             | Source Serif 4 (italic place names), IBM Plex Mono (coordinates) | `#EFE6CF` paper, `#8A5A2B` contour brown, `#2F4A3A` route green, `#3A3A3A` text | Graticule lines with lat/lon ticks; hachured elevation-profile strip; title block in the lower-right corner like a quad sheet                            |
| **Swiss**  | An International Typographic Style poster | Schibsted Grotesk 700/400, IBM Plex Mono                         | `#F5F5F0` paper, `#0A0A0A` black, `#E3000F` red                                 | 12-column grid; distance set enormous and flush left; route in black with the slowest split in red; nothing centered                                     |

### Shell tokens (`src/styles/tokens.css`)

```css
:root {
  /* color — exactly one accent */
  --paper: #ede8df;
  --ink: #1c1b19;
  --graphite: #6b675f;
  --rule: #cfc8bb;
  --accent: #d6401f; /* registration red: active state, focus, export */

  /* type */
  --font-ui: "Schibsted Grotesk", sans-serif;
  --font-mono: "IBM Plex Mono", monospace;
  --text-xs: 0.75rem; /* 12 — mono labels, uppercase, tracking 0.08em */
  --text-sm: 0.875rem; /* 14 */
  --text-md: 1rem; /* 16 */
  --text-lg: 1.25rem; /* 20 */
  --text-xl: 1.75rem; /* 28 */
  --text-2xl: 2.5rem; /* 40 */
  --text-3xl: 4rem; /* 64 */
  --tracking-label: 0.08em;

  /* space */
  --s-1: 4px;
  --s-2: 8px;
  --s-3: 12px;
  --s-4: 16px;
  --s-5: 24px;
  --s-6: 32px;
  --s-7: 48px;
  --s-8: 64px;
  --s-9: 96px;

  /* shape */
  --radius: 0;
  --hairline: 1px solid var(--rule);
  --rule-strong: 1px solid var(--ink);

  /* motion */
  --ease: cubic-bezier(0.2, 0, 0, 1);
  --dur: 150ms;
}
```

Poster palettes live as constants in each poster file, not in shell tokens. Shell components may only use `var(--…)` values. A raw hex, px or font name in a component file is a lint-level failure in review.

### Layout

- Desktop (≥1024): poster proof on the left at ~60% width, controls in a right column separated by a hairline rule. No cards.
- Tablet/mobile: the poster comes first at full width, with the controls stacked below. The export button stays pinned to the bottom edge.
- Crop marks at all 4 poster corners (12 px L-shapes in `--graphite`). The poster gets a 1px `--rule` border. No drop shadow.
- Labels are mono, uppercase, `--text-xs`, `--tracking-label`, and sit above their control, never inside it.
- Empty state: the table shows a dashed-outline 3:4 sheet labeled `DROP GPX — OR TRY THE BOSTON MARATHON` (that second part is a button that loads the fixture).

### Copy voice

Short and printer-literal. Examples: `STYLE`, `TRIM START/END`, `UNITS`, `EXPORT PNG · 300 DPI`, `EXPORT SVG`, `26.2 MI · 3:41:07`, `No timestamps — uniform line`. No exclamation marks, no "Unlock", "Seamless", "Effortless", "Magic", "Your journey".

### BANNED — do not produce any of these

- Inter, Roboto, Arial, system-ui or Poppins as a visible typeface
- Purple, indigo or blue-to-purple gradients; any gradient in the shell
- A centered hero with a headline, subhead and two buttons
- A row of 3 feature cards
- `border-radius` above 0 in the shell; pill buttons
- Blurred drop shadows (`box-shadow` with blur > 0)
- Glassmorphism, backdrop blur, neon glow
- Emoji anywhere in the UI or copy
- Icon libraries (lucide, heroicons, etc.). Draw marks as inline SVG if needed: crop marks, registration target, arrow.
- Gray-50/slate default backgrounds (`#f9fafb`, `#f8fafc`)
- Fade-in-on-scroll, bounce or spring animations, or skeleton shimmer
- Toasts sliding in from a corner. Status goes in a mono line under the export button.
- Centered body text

### Screenshot critique loop (mandatory after any UI change)

1. Run `npm run shots`. It writes `screenshots/{390,768,1440}-{empty,poster-bib,poster-survey,poster-swiss}.png`.
2. Open each PNG with the Read tool.
3. Write a critique of exactly 3 issues, ranked, checked against: the anchor, the BANNED list, alignment to the spacing scale, type hierarchy, and mobile layout.
4. Fix them, re-run, and only then report the change as done.

---

## Coding conventions

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. No `any`, and no `as` casts except on DOM query results.
- Pure functions in `src/lib`. Components stay thin: they read props/state and call lib functions.
- Function components with named exports; one component per file.
- Poster components render pure SVG: no HTML inside, no CSS classes. Inline attributes only, so export serializes 1:1.
- Fonts are imported via `@fontsource/*` in `main.tsx` for screen. `lib/export/fonts.ts` fetches the same woff2 files and inlines them as base64 `@font-face` inside the exported SVG `<defs><style>`.
- Before rasterizing, wait on `document.fonts.ready` and each `FontFace.load()`.
- State: React `useState`/`useReducer` in `App.tsx`. No state library, no router.
- Every lib function with math has a unit test using synthetic GPX from `tests/helpers/makeGpx.ts`. Exact-distance tests use a known path (e.g., 4 points 0.01° apart along one meridian) with a tolerance of 0.5%.
- Accessibility: every control has a visible label. Focus ring is `2px solid var(--accent)` with a 2px offset. The poster SVG has `role="img"` and an `aria-label` summarizing distance, time and place.
- Commit after each session checkpoint with a message like `session-3: gpx metrics + bib poster renders real data`.

---

## Definition of done

- [x] `npm run typecheck`, `npm run lint` and `npm test` all pass with zero warnings
- [x] Dropping `fixtures/boston-2026.gpx` renders a poster in under 2 seconds on a laptop
- [x] All 3 styles render the real run, and the screenshot loop has been run on all of them at 3 widths
- [x] Line weight visibly tracks pace; markers visibly grow on climbs (Newton Hills on the Boston file)
- [x] Privacy trim works, and geocoding requests never include untrimmed endpoints
- [x] SVG export opens in a browser with correct fonts; PNG export is exactly 3600 × 4800
- [x] A GPX with no timestamps and a GPX with no elevation both render without errors
- [x] Deployed (GitHub Pages now, Render later); the live URL is in the README
- [x] README has: a demo GIF, the one-line pitch, how the data → design mapping works, the commands, and credits (OSM, fonts)
- [x] Nothing from the BANNED list appears in any screenshot

---

Verified in session 8 (2026-11-30): 150 unit tests; 24 Playwright checks (12 style screenshots, 2 customization, 3 export, 7 edge-case/accessibility); the Boston file renders in under 1 s through the file picker; live site at https://adam-elharouchi.github.io/splits/.

## Do NOT build

- Strava OAuth or any Strava API calls (users export GPX themselves)
- Accounts, saving posters to a server, user galleries or sharing links
- Print ordering, payments or checkout
- 3D terrain, map tiles or basemaps (the route stands alone on paper)
- FIT/TCX parsing (GPX only)
- Multi-activity posters
- A backend of any kind
- iOS Safari PNG export
- ~~An animated replay~~ built in session 9, after the definition of done was checked.

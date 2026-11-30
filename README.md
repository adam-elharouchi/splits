# SPL:TS

**A generative design engine that maps performance data onto visual weight.** Drop the GPX file from a run and Splits sets it as a 12 × 16 in print-quality poster, where the run's own numbers drive the design.

**Live:** https://adam-elharouchi.github.io/splits/

![Demo: load the Boston Marathon, switch between Bib, Survey and Swiss, change the palette and stats, drag a block, export a 300 dpi PNG](docs/demo.gif)

## How the data becomes the design

| Data          | Design               | How                                                                                                                                                                                                                                                                                                            |
| ------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pace**      | **Line weight**      | Pace is measured over a rolling 30-second window that never crosses a pause. It's clamped to the 5th–95th percentile so a GPS spike can't blow up the line, eased with a square-root curve so one long stop doesn't flatten everything else, then bucketed into 8 stroke widths. Slow stretches print heavier. |
| **Elevation** | **Type size**        | Each mile or km marker grows with that split's climb, on an absolute scale (40 m per mile reaches full size). Flat courses stay quiet; on Boston, the Newton Hills (miles 17–21) stand out. Elevation is median-smoothed and ignores sub-meter GPS noise.                                                      |
| **Place**     | **Labels**           | Eight points along the route are reverse-geocoded with OpenStreetMap Nominatim and set beside the line in each poster's own type, skipping any that would collide.                                                                                                                                             |
| **Race**      | **Title + distance** | A marathon-length run that finishes at a World Marathon Major is titled with the race name and headlined at the official 26.2 mi / 42.2 km (the GPS figure stays visible in the app).                                                                                                                          |

Three poster styles, each with its own anchor:

- **Bib:** a paper race bib. Your bib number in giant Anton numerals, pin holes, and a perforated tear-off strip holding the splits.
- **Survey:** a USGS topographic quad. A graticule with degree/minute ticks, a hachured elevation profile, and a title block with the map scale.
- **Swiss:** an International Typographic Style poster. A 12-column grid, the distance set enormous and flush left, the slowest split in red.

Beyond the proof:

- **Replay:** watch the run draw itself on the race clock, with pace and neighborhood updating as it goes (15, 30 or 60 seconds, or scrub by hand).
- **Wall:** see the poster framed on a wall above a sofa at 12×16, 18×24, 24×32 or 30×40 in, with the print resolution each size gets from the PNG.
- **My posters:** save designs to a shelf in your browser and reopen them later. No account, nothing uploaded.

Every poster is customizable: curated palettes or custom colors, show or hide any stat the run supports (final time, moving time, pace, elevation gain, highest point, fastest and slowest split, splits table, markers, place names), and drag blocks around the sheet. Designs are remembered in your browser only.

## Privacy

Everything runs in the browser. There are no accounts, no backend, and no uploads.

- **Privacy trim:** 0.3 mi (adjustable, 0–1 mi) is cut from both ends of the route before anything is drawn, exported or geocoded, so your door never prints and never leaves the browser. Unit tests check that no exported coordinate and no geocoding request falls inside the trim.
- **Local storage:** design preferences and the geocode cache stay in this browser's `localStorage`.

## Export

- **PNG:** 3600 × 4800 px (300 dpi). Desktop Chrome, Safari and Firefox; iPhone/iPad canvases are too small, so use SVG there.
- **SVG:** a 12 × 16 in print file with its fonts embedded, so it opens correctly anywhere, offline.

## Commands

```bash
npm install
npx playwright install chromium   # once, for the screenshot loop
npm run dev                       # http://localhost:5173
npm test                          # unit tests (vitest)
npm run typecheck
npm run lint                      # eslint + prettier + design-rule check
npm run shots                     # playwright: screenshots, export and edge-case checks
npm run build                     # → dist/
```

Deploys to GitHub Pages from `.github/workflows/pages.yml` on every push to `main` (typecheck, lint and tests run first). A `render.yaml` blueprint is ready for a later move to Render.

## Built with

React 19, TypeScript, Vite, d3-geo and d3-shape. GPX is parsed with the browser's own `DOMParser`. There's no CSS framework: the shell is plain CSS on a small token set, styled as a print-shop proofing table.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), via the Nominatim reverse-geocoding service.
- Fonts (SIL Open Font License, via [Fontsource](https://fontsource.org)): Schibsted Grotesk, IBM Plex Mono, Anton, Source Serif 4.
- Demo run: the 2026 Boston Marathon, recorded and exported from Strava by the author (heart rate and cadence removed).

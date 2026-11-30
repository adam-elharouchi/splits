# Splits

A generative design engine that maps performance data onto visual weight: drop a GPX file from a run and get a 12 × 16 in print-quality poster.

- **Pace → line weight.** The route stroke gets heavier where the runner slowed.
- **Elevation → type size.** Mile/km markers grow with that split's elevation gain.
- **Place → labels.** Neighborhood names come from OpenStreetMap.

Everything runs in the browser. No accounts, no backend.

> Status: session 5. Drop a GPX file, or try the Boston Marathon, and pick one of three posters: Bib, Survey or Swiss. Neighborhood names along the route come from OpenStreetMap. Units, the privacy trim and the bib number are adjustable. Export arrives next.

Live: https://adam-elharouchi.github.io/splits/

## Commands

```bash
npm install
npx playwright install chromium   # once, for the screenshot loop
npm run dev                       # http://localhost:5173
npm test                          # unit tests
npm run typecheck
npm run lint                      # eslint + prettier + design-rule check
npm run shots                     # screenshots/*.png at 390 / 768 / 1440
npm run build                     # → dist/
```

Deployed to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`. A `render.yaml` blueprint is kept for moving to Render later.

## Credits

Map data © OpenStreetMap contributors (ODbL). Fonts: Schibsted Grotesk, IBM Plex Mono, Anton, Source Serif 4 (SIL OFL, via Fontsource).

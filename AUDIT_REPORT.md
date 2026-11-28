# FIREWATCH UB — Audit Report (before changes)

Date: 2026-11-27 · Auditor: staff-engineer pass over the full repository as received
(`firewatch-ub (6).zip`). This file records the state **before** any fix. See
`CHANGELOG.md` for what was changed afterwards.

## 1. Baseline commands

| Command | Result before fixes | Evidence |
|---|---|---|
| `npm install` | **FAILED** — `ERESOLVE`: `esbuild@^0.25` conflicts with `vite@8.4` peer `esbuild@^0.27 \|\| ^0.28`. Nothing installs, so `lint`, `test`, `build`, `dev` all fail with "tsx/tsc is not recognized". | npm log, 2026-11-27 |
| CI (`.github/workflows/ci.yml`) | **Would fail** — uses `npm ci` + `cache: npm`, but the repo ships only `bun.lock` (no `package-lock.json`) and the peer conflict above. | workflow file |
| `npm run lint` (after esbuild bump) | pass (0 errors) | `tsc --noEmit` |
| `npm test` (after esbuild bump) | 67/67 pass | `tsx --test` |
| `npm run build` (after esbuild bump) | pass; largest chunks: `RiskMap` 276 kB (82 kB gz), `vendor-react` 218 kB, `index` 212 kB, `MobileMenuDrawer` **135 kB** | vite output |
| Runtime console (`/#landing`, `/#map`) | no errors, no warnings | in-app browser |
| External sources | OpenFreeMap ✓, AWS Terrarium DEM ✓, Open-Meteo ✓ (multi-point), Esri imagery ✓, Overpass ✓ (intermittent 502), Nominatim ✓, NASA FIRMS ✓ (needs `MAP_KEY`) | `curl` checks |

## 2. Prioritized findings

Legend: **P0** broken · **P1** wrong or misleading · **P2** UX / perf / security hardening · **P3** polish.

### P0 — broken

| # | Where | Problem | User impact | Fix |
|---|---|---|---|---|
| P0-1 | `package.json` devDeps `esbuild ^0.25.0` | Peer conflict with Vite 8 → `npm install` fails | Nobody (teacher, CI, new dev) can run the project from a clean clone | Bump to `esbuild ^0.28`, generate `package-lock.json` |
| P0-2 | `.github/workflows/ci.yml` | `npm ci` with no lockfile | CI red on every push | Commit `package-lock.json` |
| P0-3 | `package.json` `start:prod` | `NODE_ENV=production node …` is POSIX-only | `npm run start:prod` fails on Windows (the author's OS) | Set `NODE_ENV` inside the server bundle / use cross-platform script |

### P1 — wrong or misleading (data honesty)

| # | Where | Problem | User impact | Fix |
|---|---|---|---|---|
| P1-1 | `src/data/ubGeoData.ts:58-315` | **District "polygons" are axis-aligned rectangles** that overlap each other (e.g. Songinokhairkhan box covers parts of Bayangol). OSM has real admin_level=6 boundaries for all 9 districts. | Map visibly wrong to anyone from UB; khoroo points get clamped into fake boxes; point-in-district lookups are wrong | Bake real OSM boundaries (`scripts/build-geodata.mjs` → `src/data/geo/ubDistricts.json`), use them everywhere |
| P1-2 | `src/data/ubGeoData.ts:373-580` | 14 fire stations with invented codes (`ГОУ-xx`), vehicle and personnel counts; several coordinates are 2–4 km off the OSM-mapped station (e.g. unit 18). Presented without a DEMO badge. | Response-time / nearest-station answers can be wrong; looks like official NEMA data | Use OSM `amenity=fire_station` positions (12 verified), flag fleet numbers as DEMO |
| P1-3 | `RiskMap.tsx:159-170` `UB_HEATMAP_HOTSPOTS` | 10 hand-typed "danger scores" merged into the heat surface with `isModelled: false` | Hand-picked numbers are shown as if measured | Remove; derive surface from khoroo scores + real OSM ger density |
| P1-4 | `src/data/ubKhorooGenerated.ts` | ~170 of 204 khoroos are synthesized points; tooltips say "modelled" but the map shows them as precise dots | Users may read a dot as the real khoroo office | Show khoroos as approximate (Voronoi) cells inside real district borders with "approximate boundary" label |
| P1-5 | `src/utils/mlModelEngine.ts:178-202` | **Target leakage**: positive khoroo-months get weather from the exact incident day, negatives get the monthly mean → weather features differ *because of the label* | Inflated AUC; model learns the aggregation, not fire weather | Use the same district-month aggregate for every row |
| P1-6 | `mlModelEngine.ts:542-593` | Platt calibration fitted on the first half of validation, then AUC/Brier/ECE reported on **all** validation rows (including the calibration half) | Optimistic metrics, ECE gate easier to pass | Calibrate on a train-tail slice; evaluate only on untouched rows |
| P1-7 | `mlModelEngine.ts` | Single chronological split, no spatial blocking, no per-prediction contributions, training runs on the main thread / request thread | No uncertainty on metrics; no "why" for a prediction; UI jank for large CSVs | Rolling-origin temporal CV + district-blocked spatial CV, per-feature contributions, Web Worker |
| P1-8 | `mlModelEngine.ts:679-699` | Inference uses *current* temp/RH while training uses *daily max temp / min RH* | Train/serve skew | Use today's daily max/min from the forecast when available |
| P1-9 | `README.md` | Still the Google AI Studio boilerplate (banner image, "Run and deploy your AI Studio app") | First thing a teacher opens describes a different app | Rewrite (MN + EN) |
| P1-10 | `package.json` `"name": "react-example"` | Template name | Unprofessional, wrong in logs | Rename to `firewatch-ub` |
| P1-11 | `.env.example` `GEMINI_MODEL="gemini-4-hydrogen"` | Model id cannot be verified; may not exist | AI explanations silently fall back / fail | Document as configurable, default to fallback, show AI status honestly |

### P2 — UX, performance, security hardening

| # | Where | Problem | Impact | Fix |
|---|---|---|---|---|
| P2-1 | `RiskMap.tsx` (2 130 lines) | God component: tiles, layers, search, controls, legend, 3D, panels in one file | Hard to change without regressions | Split into `map/core`, `map/layers`, `map/controls`, `map/panels`, `map/hooks` (<400 lines each) |
| P2-2 | `Tactical3DOverlay.tsx` (1 150 lines) | Canvas **pseudo-3D** drawn over a 2D Leaflet map; redrawn on every move; no real pitch/rotation/terrain | Not real 3D; costly redraws | Real 3D with MapLibre GL `fill-extrusion` + raster-DEM terrain + hillshade |
| P2-3 | `ThermalHeatLayer.tsx` + worker | CPU heat raster recomputed on pan/zoom in a worker and blitted to canvas | Extra work every move; blurry during zoom | GPU `heatmap` layer |
| P2-4 | `RiskMap.tsx:248-306` | "Max 2 overlays" rule silently turns layers off | Confusing: user enables a layer and another one disappears | Independent toggles with a proper legend per layer |
| P2-5 | `RiskMap.tsx:609-698` | Every live-weather update clears and rebuilds all Leaflet district/khoroo layers and re-binds tooltips | Avoidable GC + flicker | Data-driven styling (`setData` / feature-state) |
| P2-6 | Map layers | No hospitals, no roads/access layer, no ger-zone layer, no wind arrows, no time slider, no per-layer source badge / timestamp | Spec gaps | Add with REAL / MODELLED / DEMO badges and UTC+8 timestamps |
| P2-7 | Map search | Substring match only, no keyboard navigation, no ARIA combobox | Not accessible; misses "Баянзурх" vs "Баянзүрх" | Normalized fuzzy search, ↑/↓/Enter, `role="combobox"` |
| P2-8 | `server.ts:210` `/api/weather?force=1` | Public cache-bypass with no rate limit | Anyone can hammer Open-Meteo through the server | Rate-limit `force` |
| P2-9 | `security.ts:293` CSP | Missing `blob:` in `worker-src`, missing tile/DEM hosts in `connect-src` | A WebGL map (MapLibre) would be blocked in production | Extend CSP for the hosts actually used |
| P2-10 | `useFireRiskState.ts:93` | Window listeners added, never removed | Minor leak in tests / HMR | Return teardown |
| P2-11 | `MobileMenuDrawer` chunk 135 kB | Pulls `motion` + many icons into a menu | Slower first open on phones | Lighter drawer, CSS transitions |
| P2-12 | `GlobalFireBackground` / `AmbientFireBackground` | Full-screen canvas RAF loops running behind every page | Battery + frame budget on phones | Pause when hidden, cap DPR, honour reduced-motion (partly done) |
| P2-13 | Dark mode (`index.css:209+`) | Implemented by overriding hard-coded Tailwind arbitrary colours (`.dark .bg-white {…}`) | Fragile; misses new classes | Semantic design tokens (CSS variables) |
| P2-14 | `dist-server/server.mjs` and `.aistudio/` committed in the zip | Build output and tool screenshots in the source tree | Noise, stale bundle | `.gitignore` + remove |
| P2-15 | PWA `public/sw.js` | Shell only; no last-known risk snapshot; map unusable offline | Offline promise not kept | Cache last risk snapshot + static geo JSON |

### P3 — polish

| # | Where | Problem | Fix |
|---|---|---|---|
| P3-1 | Many components | Emoji used as icons (🚒 📍 🛰️) — inconsistent rendering across OSes | Lucide icons / SVG |
| P3-2 | `RiskMap.tsx` | Mixed `text-[10px]`…`text-[11px]` micro type, low contrast on satellite | Type scale tokens, minimum 12 px for body text |
| P3-3 | `PersonalPortal.tsx:693,722,777`, `FireSimulationLab.tsx:284` | `as any` casts | Typed unions |
| P3-4 | No Playwright smoke tests, no ADRs | | Add |
| P3-5 | `vite.config.ts` | Comment about AI Studio HMR left in | Clean up |

## 3. Strengths worth keeping

- Strict demo/real separation already exists (`dataOrigin`, `isDemo`, tests proving demo rows are excluded from training).
- ML gate (AUC ≥ 0.65, Brier < baseline, ECE ≤ 0.12) and "probability locked" UX are honest by design.
- Server security is above average: fail-closed admin token, constant-time compare, rate limits, CORS allowlist, PII detection on CSV import, k-anonymity (k = 5) on public heat clusters.
- 9-district multi-point Open-Meteo already implemented server-side with stale/unavailable states and direct-fetch fallback for static hosting.
- Emergency numbers 101/105 are surfaced; no in-app fire reporting.

## 4. Real data that is available (verified 2026-11-27)

| Source | What | Verified |
|---|---|---|
| OSM via Nominatim | 9 district boundary relations (admin_level 6), ids 14669140–14669148 | ✓ |
| OSM via Overpass | 12 fire stations (`amenity=fire_station`, after removing 3 mis-tagged companies + 1 boiler house), 116 hospitals | ✓ |
| OSM via Overpass | 37 709 `building=ger` ways out of 331 685 buildings inside UB → real ger-density grid | ✓ |
| OSM | Fire hydrants (`emergency=fire_hydrant`) | **0 mapped** — hydrant layer cannot be real; shown as "no open data" |
| OSM | Khoroo boundaries (admin_level 7–9) | **none mapped** → approximate Voronoi cells, labelled as such |
| OpenFreeMap | Vector tiles incl. `building` (`render_height`) and `transportation` (`surface=paved/unpaved`) | ✓ |
| AWS Terrain Tiles (Terrarium) | Keyless DEM for terrain + hillshade | ✓ |
| Open-Meteo | current + hourly + daily, multi-point (one point per district) | ✓ |
| NASA FIRMS | Active-fire hotspots (VIIRS/MODIS) — requires free `FIRMS_MAP_KEY` | endpoint ✓, key not available in this environment |
| NSO 1212.mn | Population by district/khoroo | not integrated (no stable keyless JSON API verified) — population values stay labelled **reference/DEMO** |

## 5. Plan (phases, in the order executed)

1. **P0 unblock** — fix install/CI/prod start; CSP + rate-limit hardening.
2. **Real data foundation** — bake OSM borders, stations, hospitals, ger/building grid; re-place khoroos by building density; hourly forecast.
3. **Map rewrite** — MapLibre core, layers with provenance, search, panel, time slider, table view, citizen 3-tap flow.
4. **3D tactical** — terrain, OSM buildings, fire-spread simulation, OSRM route, smoke, camera presets.
5. **ML honesty** — leakage + calibration fixes, spatial-temporal CV, contributions, demo-only ML lab in a worker, model card.
6. **UI system & wow features** — design tokens, How-it-works page, presentation mode, share card, offline PWA.
7. **Quality & docs** — unit + Playwright tests, perf probe, README (MN/EN), CHANGELOG, ROADMAP, ADR, DATA.

## 6. Status after 2.0.0

| Finding | Status |
|---|---|
| P0-1 install, P0-2 CI lockfile, P0-3 start:prod | **Fixed** |
| P1-1 rectangular districts | **Fixed** (real OSM borders, tested) |
| P1-2 station positions / fleet | **Fixed** (11 OSM-snapped, flags for unverified + DEMO fleet) |
| P1-3 hand-typed hotspots | **Fixed** (removed) |
| P1-4 synthesized khoroo dots | **Fixed** (building-weighted placement + approximate cells, labelled) |
| P1-5 ML leakage, P1-6 calibration, P1-7 CV/contributions/worker | **Fixed** (tests in `mlHonesty.test.ts`) |
| P1-8 inference train/serve skew (current vs daily-max weather) | **Open** — documented in the model card; matters only once real data exists |
| P1-9 README, P1-10 package name | **Fixed** |
| P1-11 unverifiable Gemini model id | **Mitigated** — AI is optional, server-side, fallback model configurable; UI shows when unavailable |
| P2-1…P2-7 map structure, perf, layers, search | **Fixed** |
| P2-8 `force=1` abuse, P2-9 CSP | **Fixed** |
| P2-10 listener teardown | **Fixed** (`stop()`) |
| P2-11 heavy mobile menu chunk | **Fixed** (135 kB → 10 kB) |
| P2-12 background canvases | **Improved** (½-res, 30 fps); default-off on low-power devices is ROADMAP #1 |
| P2-13 dark mode via overrides | **Partly** — new UI uses tokens; legacy pages still use the override layer (ROADMAP #5) |
| P2-14 build output in tree | **Fixed** (`.gitignore`, removed) |
| P2-15 offline | **Fixed** (tiles + last-known data) |
| P3-1 emoji icons | **Fixed in the map** (canvas/SVG icons); legacy pages unchanged |
| P3-3 `as any` | **Fixed** (typed unions) |
| P3-4 Playwright, ADR | **Fixed** |

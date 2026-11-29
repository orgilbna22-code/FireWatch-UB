# Changelog

## 2.3.3 — 2026-11-29 · Police view removed

- **Removed** the "Police" audience role and its `#police` page. Its needs were never confirmed, and the page said so ("temporary page · need unconfirmed"), which looked unfinished in a presentation. The role selector now offers Citizen and Fire command.
- **Older visits:** a saved "police" role falls back to Citizen, and an old `#police` link opens the home page (unit-tested).
- **Kept:** the police number 102 still appears in the safety guidance, because it is real information.

## 2.3.2 — 2026-11-29 · Full-site audit

Every one of the 15 pages was walked on the live site: console, broken text, unnamed controls, overflow, English left in the Mongolian interface, then Lighthouse accessibility on each.

- **An action for every risk level.** Australia's fire-danger ratings pair each level with one thing to do ("plan and prepare", "be ready to act"). The hero and the area panel now say what to do under the level word (e.g. Moderate → "Check stoves, chimneys and wiring"). Ours is a MODELLED index, not an official warning, so the actions are prevention only, never evacuation orders.
- **Contrast (WCAG AA).** In the light theme, brand orange #FF633C text was 2.8:1 on white, teal #12B89A 2.5:1 and red #E93B2F 3.4:1, below the 4.5:1 that small text needs. In the light theme they now render as darker shades. On the app's dark panels the bright originals stay, because they already pass there. White words on orange buttons get a deeper orange (4.6:1). The dark theme is unchanged.
- **Result:** Lighthouse accessibility is **100 on all 15 pages**. Inner pages scored 87–96 before. The second pass also fixed white on the alert red (4.1:1 → deeper red), grey text on dark dashboard cards, emerald text on light panels, and 75 %-opacity grey hints in the personal plan.
- **Form names.** 6 weight sliders, 2 personal-plan inputs (the phone field is now `type="tel"`) and 3 selects got accessible names.
- **Heading order.** Skipped levels fixed on weather, explorer, emergency, incidents, personal, calendar and the admin gate. The map page had no heading at all and now has a screen-reader h1.
- **Mongolian interface.** Translated the English left in it: "ANALYTICS DASHBOARD", "GOVERNANCE & DATA MANAGEMENT", "Dynamic Weight", "DEMO DATA", "Doc Ref", "DEMO BASELINE / MIXED" and "… MODE" in the fire simulation.

## 2.3.1 — 2026-11-28 · Hero map: picking a district

Picking a district on the hero spike map was unreliable. A test hovering each label showed 3 of 6 selecting a **different** district.

**Causes**
- Pointer moves over a label also reached the map underneath. There they picked whichever thin spike was nearest, often a neighbouring district's tall spike.
- Spikes 3 px wide overlap each other, so the "nearest spike" jumped between districts as the mouse moved.
- The readout followed the hover. Moving the mouse down to "Show on map" passed over other districts and then fell back to the top district, so the button could open a district the user never chose.

**Fixes**
- **Pick by ground region.** The district under the pointer now comes from its real outline on the ground plane (point-in-polygon, unit-tested). Regions are large and never overlap, so the choice is stable.
- **Hover and selection are separate.**
  - Hover previews: an outline on the ground and a small tooltip ("Click to select"). Nothing dims and the readout does not move.
  - A click, tap or Enter selects: other districts recede, and the readout and its "Show on map" button follow the selection only.
  - "Show the whole city" clears the selection.
- **Labels own their pointer events,** so hovering a label can no longer pick what lies beneath it.
- **Phones:** all 6 districts appear as 44 px buttons in a 2-column grid under the map. No sideways scrolling, and every name fits at 360 px.
- **Design:** the selected district gets a crisp outline instead of a muddy colour tint. Dimmed districts fade towards the background instead of forming a grey mass. A short hint says how to pick a district.

## 2.3.0 — 2026-11-28 · Hero spike map

The landing hero visual was a tilted dark slab of evenly sized dots. It had no place names, no legend and no way to tell what it showed. It is now a **spike map** of Ulaanbaatar (the form used by Alasdair Rae's population maps and D3's spike-map example): height is read linearly, so it compares honestly.

- **One spike per ~450 m cell of the real OSM building grid.** Height = buildings in the cell (REAL, linear scale). Colour = today's modelled khoroo risk (MODELLED), in the same 4 colours as the map legend.
- **Context:** real OSM district outlines on the ground, faded at the edges, and the 12 OSM fire stations as beacons.
- **Understandable on its own:** district name labels with today's score, a readout card (district, score/100, level, buildings, fire stations), and a legend with REAL / MODELLED badges.
- **Interactive:** hover or focus a district (mouse, keyboard or tap) and the other districts dim to grey while its ground is tinted. "Show on map" opens the map at that district's riskiest khoroo.
- **One orchestrated moment:** spikes rise once from Sükhbaatar Square outwards (1.7 s), then the labels fade in. After that nothing animates until someone points. The old infinite CSS float is gone. With reduced motion, everything is drawn at once.
- **Performance:** Canvas 2D, painted only while something changes, with no `shadowBlur` (one pre-rendered glow sprite instead). A full frame measured 6–10 ms in dev mode. The 52 kB grid still loads after first paint. The stage keeps a fixed aspect ratio, so CLS is 0.
- **Lighthouse** (production build): landing mobile 94 (TBT 120 ms, was 170 ms), landing desktop 100, a11y / BP / SEO 100.
- Geometry (projection, fitting, draw order, hit-testing) is in `spikeGeometry.ts`, with 6 unit tests.

## 2.2.1 — 2026-11-28 · Post-deploy audit

Audit of the live Render site against the local build.

### Fixed
- **Soft 404s.** `/favicon.ico`, `/sitemap.xml` and any missing file (`/x.js`) returned the HTML app shell with status 200. Missing files now return a real 404; unknown `/api/*` paths return JSON `{"error":"Not found."}` instead of an HTML error page.
- **Favicon and sitemap added** (`public/favicon.ico`, `public/sitemap.xml`; `robots.txt` now points to the sitemap).
- **Console warning on every map load** (`Image "wood-pattern" could not be loaded`): the OpenFreeMap style references a sprite its own sprite sheet lacks. A `styleimagemissing` handler supplies a transparent pixel.
- **Touch targets.** The backdrop-fire pill (Soft / Vivid / Off), the audience button, the legend toggle and the credits toggle were 15–25 px tall on phones. They keep their look but get a ≥44 px invisible hit area on touch screens (`.fw-hit`).

### Still open (needs a push to Render)
- Live weather on Render shows "unavailable" until commit `6d5824a` (browser fallback + server cooldown for Open-Meteo HTTP 429) is deployed.

## 2.2.0 — 2026-11-28 · "How far is help?"

Walkthrough by persona → `ISSUES.md` (P0–P3), fixed in order. Every batch: `npm run lint` + `npm test` + `npm run build`; e2e at the end.

### P0 — distance & response card
- **Response card** (area panel, any selected point). It shows:
  - the giant road km to the nearest fire station, with a count-up and gradient;
  - the ETA as a **range** (e.g. "5–10 мин") rather than a single number;
  - the station code and name, plus the 2nd and 3rd stations, each with an estimated road km and ETA range;
  - the nearest *named* hospital (REAL OSM), and hydrants shown as **"no open data (OSM has 0)"**;
  - ger road access (MODELLED) with a "narrow lanes +N min" chip;
  - "In an emergency call 101 — this is an estimate, not dispatch".
- **The point is honest about what it is**: GPS fix → "Таны байршил", map click → "Сонгосон цэг", otherwise khoroo or district centre. Previously the GPS fix and click position were discarded.
- **ETA model** `src/utils/response.ts` (+4 tests): 28 km/h, rush hour 08–10/17–20 UB time −30 % speed, Nov–Mar −15 %, turnout 1–2 min, access penalty. The active conditions are shown as chips.
- **On the map**:
  - A dashed straight connector with a "N км (шулуун)" label appears immediately.
  - "Замаар хэмжих" calls OSRM: on user action only, one request at a time, 7 s timeout (the caller's abort no longer disables the timeout), cached.
  - The OSRM road line uses a teal → amber → ember gradient (help → fire) and **draws itself in once** in 0.9 s via `line-gradient`. There is no continuous animation, so the map does not repaint while idle. Reduced motion skips the draw-in.
  - "Зураг дээр" fits the route.
- **3D tactical** (the reported screenshot):
  - The route now carries an on-map "**2.1 км (зам)**" label and a station marker.
  - The HUD shows a giant km, the ETA range, road vs straight km with REAL/ESTIMATED badges, and rush/winter chips.

### P1 — install, update, trust
- **SW v5 never auto-activates.** v4 called `skipWaiting()` on install and then deleted the old shell cache, so an open tab could request lazy chunks that no longer existed. The new worker now **waits**, a "Шинэ хувилбар бэлэн — Шинэчлэх" toast posts `SKIP_WAITING`, and the page reloads exactly once on `controllerchange`. It checks for updates hourly and when the tab becomes visible.
- **Install prompt** after real engagement (an area opened, or 45 s), never on first paint; "Not now" = 14-day snooze; iOS gets the Share → Add to Home Screen hint.
- **Offline banner**: "Офлайн — сүүлд мэдэгдсэн эрсдэл (N мин өмнө)". This uses a 1 kB `lastLive` store; importing the weather module there would have added 135 kB to the entry chunk (measured and avoided).
- **Status-bar colour** follows the in-app theme (#F3F5F9 light / #070B16 dark) at boot and on toggle.
- **Live freshness**: "N мин өмнө" beside LIVE on the hero and on the map weather chip, ticking every 30 s and turning amber after 30 min.

Verified on the production build with `scripts/pwa-check.mjs`: 6/6 checks. The SW controls the page; a changed `sw.js` sits in `waiting`; the toast appears; refresh activates it and reloads once; an offline reload boots and shows the banner; there is no install prompt before engagement and there is one after.

### P2 — colour & motion (CSS-only, transform/opacity, AA)
- Tokens:
  - warm ember → amber → gold (`--fw-warm-1..3`, `--fw-grad-warm`);
  - cool night → blue → teal (`--fw-cool-1..3`, `--fw-grad-cool`);
  - `--fw-grad-help` and `--fw-grad-risk`;
  - text-safe `--fw-warm-text` / `--fw-cool-text` per theme.
- Gradient hairline borders, built with a masked pseudo-element so there is no layout cost, on bento cards, the response card and toasts. Hover-capable devices get a soft perspective lift.
- A static mesh glow behind the hero, in both themes and without animation.
- **Risk gradient bar** (`RiskScaleBar`) on the landing hero, the area panel header and the map legend. Its numbers and words mean it does not rely on colour alone.
- **Reveal on scroll** for landing sections (IntersectionObserver). Content is hidden only once JS has armed it, it is skipped under reduced motion, and it causes no CLS.

### Measurements (production build, `scripts/perf.mjs`, headless Chromium, SwiftShader)
| Metric | 2.1.0 | 2.2.0 |
|---|---|---|
| Entry JS chunk | 121 kB (39 kB gz) | 129 kB (42 kB gz) — PWA toasts, scale bar, freshness |
| Baked UB data chunk | auto-split, unnamed | `data-ub` 133 kB (37 kB gz), explicit long-cached group |
| Map chunk (`RiskMap`) | 123 kB (40 kB gz) | 135 kB (43 kB gz) — response engine, card, route layer |
| Landing JS transferred | not recorded | 575 KB |
| Landing LCP, mobile 4× CPU | 0.95 s | 1.4–1.6 s (2 runs) — under the 2.5 s target, slower than 2.1 |
| Landing LCP, desktop | 2.4 s | 2.4 s |
| CLS (landing, map) | 0.001 / 0 | 0 / 0 |
| Map pan, long tasks > 100 ms | 0 | 0–1 |

### Lighthouse 12.8.2 (production build, `scripts/lighthouse.mjs`, mobile = Moto G emulation, slow 4G, 4× CPU)
| Page | Perf before → after | A11y | Best pr. | SEO | LCP after | TBT after | CLS |
|---|---|---|---|---|---|---|---|
| Landing, mobile | 66 → **93–95** (3 runs) | 93 → **100** | 100 | 92 → **100** | 2.4 s | 110–200 ms | 0 |
| Landing, desktop | 98 → **100** | 98 → **100** | 100 | 92 → **100** | 0.6 s | 10 ms | 0 |
| Map, desktop | 63 → 92 → **96** (after lazy MapLibre) | 96 → **100** | 100 | 92 → **100** | 0.9 s | 130 ms | 0 |
| Map, mobile | 28 → 46–48 → **65–66** (after lazy MapLibre) | 96 → **100** | 100 | 92 → **100** | 3.1 s | 1.5–1.6 s | 0 |

What Lighthouse found and what fixed it:
- **No text compression in production (the biggest win).** `scripts/precompress.mjs` decided whether it was "run directly" by comparing `import.meta.url` with `file://${argv[1]}`. On Windows those never match (`file:///C:/…` vs `file://C:\…`), so every build **silently skipped Brotli/gzip** and the server sent raw JS. It now uses `pathToFileURL`. Text assets go from 3.1 MB to 731 KB with Brotli (MapLibre alone 1 MB → 241 KB over the wire).
- **LCP element = the hero number**, which counted up from 0 over 1.2 s and was re-painted as LCP each time. It now renders the real value at once, and the scale-bar marker still glides.
- **Decorative fire canvas** started 600 ms into load, in the critical window. It now waits for `load` + idle (≤3 s). Mobile landing variance went from 74–94 to 93–95.
- **Accessibility**:
  - Icon-only "Start tour" button had no name.
  - Header buttons' accessible names did not contain their visible text (EN / audience).
  - `h4` skipped a level.
  - White text on `#ff633c` was 2.96:1. Primary buttons and the active header CTA now use an ember gradient from #cc420e (4.8:1).
- **SEO**: `/robots.txt` returned the SPA's HTML (57 "errors"). There is now a real `public/robots.txt`.

#### Map start-up refactor (mobile 46–48 → 65–66, desktop → 96)
Profiled first (`scripts/profile-map.mjs`, CPU-profile of the map page at 4× CPU; `scripts/time-mapdata.ts` for the data builders). The app's own map-data work was small (~40 ms at 1×); the problem was **ordering**:
- **MapLibre is now lazy-loaded** (`core/maplibreLoader.ts`). The map page chunk imported the 1 MB engine statically, so the search bar, welcome card and panels could not render until it had downloaded and evaluated. Now the UI paints first, a "Газрын зураг ачаалж байна…" placeholder shows, and only `Map`/`Popup`/`Marker` construction waits for the engine.
- **Build config bug found on the way.** The `vendor-maplibre` split rule also matched the `?url` worker import, so a 30-byte string module made the whole 1 MB chunk a *static* dependency again. The rule now excludes the worker. Verified: the map chunk has 0 static imports of the engine.
- **Map credits rendered by React** (`controls/MapAttribution.tsx`), with the same credits MapLibre showed (OpenFreeMap, OpenMapTiles, OpenStreetMap; plus Esri for satellite and Mapzen when terrain is on). They are on screen immediately instead of after engine start (on mobile they were the LCP element at 5.1 s). Below 640 px they collapse to "© OpenStreetMap ⓘ" and expand on tap, so they never cover the legend; checked at 375 px. A deployment with a custom `VITE_MAP_STYLE_BASE` falls back to MapLibre's native control, because we can't know that server's credits.
- `formatUbStamp` reuses one `Intl.DateTimeFormat` (it built a new one every map render). `assignCellsToKhoroos` is cached (landing and map both asked for it) and rejects districts by bounding box before the polygon test.

Mobile LCP 5.1 → 3.1 s, TBT 2.5–4.4 → 1.5–1.6 s. Desktop map 96. Landing unchanged (mobile 94).

### Screenshots
`docs/screenshots/v22/`:
- `after-resp-{desktop,mobile}-{dark,light}.png`
- `after-tactical-route.png`
- `after-home-*.png`
- `after-pwa-{update-toast,offline,install}.png`

"Before" = the reported screenshot plus `docs/screenshots/tactical-3d.png` and `map-panel-light.png` from 2.1.

### Tests
- Unit 82/82 (4 new); e2e 16/16. The guided-tour test exposed a real bug: the slide timer counted a blocked main thread (map start-up behind a slide) as reading time and skipped slide 2. Each timer tick is now capped at 400 ms.
- The khoroo-click test now asserts the card, its ETA range, the 3 stations, the ESTIMATED badge, the 101 note, and the on-map km label.

### Still open (with reasons)
- **Map page on mobile Lighthouse: 65–66.** What remains is MapLibre itself, ~1.5 s of TBT: evaluating its 1 MB bundle and compiling WebGL shaders. In headless Lighthouse that WebGL runs in **software**, which inflates it; a real phone does it on the GPU. Deferring it further would not remove those tasks. Re-measure on a real mid-range phone before changing engines or baking more data.
- **Mobile landing LCP** went from 0.95 s to about 1.5 s. It is still under 2.5 s, but the cause has not been profiled yet. The likely suspect is the hero scale bar and the mesh painting before the headline.
- **ETA is not validated against real NEMA response logs.** No public dataset exists. The model and its assumptions are on screen and in `docs/DATA.md`.
- **OSRM uses the civilian car profile on the public demo server.** Self-host it for an agency deployment.

## 2.1.0 — 2026-11-28 · "Smooth, readable, premium"

### Findings for the 4 reported screenshots (root causes)
| # | Symptom | Root cause | Fix |
|---|---|---|---|
| 1 | Station popup text grey, unreadable | `maplibre-gl.css` loads after our CSS (map chunk) and forces `.maplibregl-popup-content { background:#fff }`, while the text used our dark-theme token → light text on white (~1.1:1) | Higher-specificity, token-based popup styles. Measured: dark `#eef1ff` on `rgba(12,17,32,.96)` ≈ 16:1, light `#0b1020` on white ≈ 19:1 |
| 2 | "Today is my home safe?" card stays white in dark mode | `FamilyQuickView` built classes at runtime (`${tone}/80`) which Tailwind never generates, and its pastel gradient (`from-emerald-50 to-teal-50`) had no dark override | Token-driven `.fw-band` (`data-level`) + a generated **theme bridge** that flips the whole Tailwind palette in dark mode (`scripts/gen-theme-bridge.cjs` → `src/styles/theme-bridge.css`), so no pastel surface can get stuck again |
| 3 | "3D сценари" freezes badly | Measured with the CPU profiler: **5.0 s of WebGL shader linking** (`getProgramParameter`) + 1.2 s texture uploads. Turning on terrain recompiles every layer's shader and renders all 2D layers to textures each frame; the ember **heatmap** layer added another program + framebuffer; a marching-ants route animation forced a full 3D repaint ~12×/s; city-wide extrusions doubled the GPU work | No terrain in the tactical scene (terrain is an opt-in layer now), ember glow as a blurred circle layer (shader already compiled), static route, only simulated buildings extruded around the incident |
| 4 | Start-page flame looked rough | Canvas sparks + CSS shapes | New **FlameMark**: three layered vector tongues with gradients, GPU-composited CSS transforms, glass "app-icon" tile; static under reduced motion |

### 3D scenario lag — before → after (main thread, same script, headless)
| Metric | Before | After |
|---|---|---|
| Long tasks while opening + running the scenario | 6 (6 984 ms total) | 3 (394 ms total) |
| Longest task | 2 452 ms | 200 ms |
| Shader linking | 5 001 ms | 111 ms |
| React work | ~55 ms | ~53 ms (was never the bottleneck) |

### Other measured improvements (production build, `scripts/perf.mjs`; software WebGL, so absolute numbers are pessimistic)
| | 2.0.0 | 2.1.0 |
|---|---|---|
| Main JS chunk | 282 kB (83 kB gz) | 121 kB (39 kB gz) |
| Landing LCP, mobile 4× CPU | 2.1 s | 0.95 s |
| Landing LCP, desktop | 3.3 s | 2.4 s |
| Landing longest task, desktop | 1.9 s | 0.8 s |
| Map pan, desktop: long tasks / fps (software GL) | 1 / 9 | 0 / 13 |
| Map pan, mobile 4× CPU: long tasks > 100 ms | 0 | 0 |
| Interaction latency: open layer panel | 944 ms | 304 ms (blur removed from opaque panels) |
| Interaction latency: select khoroo / open time slider | — | 144 ms / 16 ms |

### Design v3 — Liquid glass · Bento · Giant type · Soft 3D
- **System font stack** (SF Pro on Apple, Segoe UI Variable on Windows, Roboto on Android; full Cyrillic) — Google Fonts removed: no font download, no font-swap shift.
- **Liquid glass** (gradient fill, edge highlight, 20 px blur + saturation) only on small floating surfaces; **solid while the map moves**, solid on low-power devices, and never on opaque panels.
- **Adaptive quality**: if the map renders < 30 fps during two camera moves, the pixel ratio drops to 1× and glass switches to its solid fallback.
- **Giant type** + strict scale (`.fw-giant`, `.fw-hero-num`, `.fw-display`), **soft-3D bento cards** with spring hover, transform/opacity-only motion.
- New **start page**: giant headline, today's city risk as a hero number (count-up, MODELLED badge), live weather (REAL), three clear actions, and a 3D-tilted **real-data city** drawn once from the 3 713 OSM building cells (no per-frame JS). Bento: top-5 khoroos (tap → map), weather, 101/105, 3D teaser, honest ML, tip of the day, real-data counts, presentation.
- **Map "heatmap" polish** (logic unchanged): dots fade in when data loads, colour transitions when the time slider moves, unified hover readout (khoroo, level, MODELLED + this cell's OSM building/ger counts).
- **Presentation v2**: 9 steps / ~2 min — full-screen cinematic slides (problem, data, ML, users, 101/105) with counting numbers over a pre-loaded map, then live map steps (city fly-over, khoroo, 48 h, 3D simulation). Skip, pause, progress, keyboard. The "real call rows" number is live, not hard-coded.
- **Khoroo checklist**: "What to do now" is a tickable checklist with progress, remembered per area on the device.
- **Deep links**: `#map/<khoroo-id>` opens a khoroo directly and updates as you select.
- Light-mode AA fixes for legacy muted text via an inherited `--fw-legacy-muted` token (dark "inverse" cards resolve it to a light grey).

### Still open (and why)
- Real-GPU Lighthouse/INP numbers: this environment only has software WebGL; run Lighthouse on a mid-range laptop and phone for the official figures.
- Legacy secondary pages (dashboard, districts, reports) inherit the new fonts, glass header and theme bridge but keep their original layouts; a full bento re-layout of each is roadmap work.
- Winter-smoke story view and axe-core CI: not started (ROADMAP #2, #9).

## 2.0.0 — 2026-11-27 · "Real map, real 3D, honest ML"

Started from `firewatch-ub (6).zip`. Audit first ([AUDIT_REPORT.md](AUDIT_REPORT.md)), then fixes in priority order. Every phase ended with `npm run lint`, `npm test` and `npm run build` passing.

### Before → after (key screens)

| | Before | After |
|---|---|---|
| Map | ![before](docs/screenshots/before-map-default.png) | ![after](docs/screenshots/map-overview.png) |
| 3D tactical | ![before](docs/screenshots/before-map-tactical3d.png) | ![after](docs/screenshots/tactical-3d.png) |

Before: Leaflet raster map, rectangular district "polygons", hand-typed hotspot scores, canvas pseudo-3D. After: MapLibre GL, real OSM borders, a dot-matrix of 3 713 real inhabited cells coloured by risk, real 3D buildings with a building-level fire-spread simulation.

### P0 — broken → fixed
- `npm install` failed (esbuild 0.25 vs Vite 8 peer range) → esbuild ^0.28, `package-lock.json` committed, stale `bun.lock` removed. CI (`npm ci`) works again.
- `start:prod` used POSIX env syntax → `scripts/start-prod.mjs` (works on Windows).

### P1 — wrong or misleading → fixed
- **District borders were rectangles.** Replaced with the real OSM boundaries of all 9 districts (`scripts/build-geodata.mjs`). A test asserts every khoroo lies inside its real district.
- **Khoroo placement was random** inside huge (partly mountainous) polygons → building-weighted k-means over the **real OSM building grid** (35 175 gers, 320 444 buildings); per-khoroo OSM building/ger counts are now REAL-derived; response time uses the real nearest OSM fire station.
- **Fire stations**: 11 of 14 reference units snapped to their real OSM position (one was 3.5 km off), 1 OSM-only unit added, 3 unverified units flagged; fleet numbers labelled DEMO / unknown.
- **Hand-typed hotspot scores** (shown as non-modelled) removed; the heat surface is now khoroo score × real building density.
- **ML target leakage** (fire-day weather for positives, monthly means for negatives) removed; **optimistic calibration** (Platt fitted on half the validation set, metrics on all of it) replaced by a fit / calibration / test time split; **spatial-temporal CV** (rolling origin + leave-one-district-out) and **per-prediction contributions** added. New tests prove no leakage and that DEMO rows can never change a real model.
- README (AI Studio boilerplate) and package name (`react-example`) replaced.

### Map (Workstream 1) — new
- MapLibre GL JS 6 ([ADR 0001](docs/adr/0001-maplibre-gl.md)), 4 keyless basemaps (OpenFreeMap tactical-dark / light / streets + Esri satellite), offline fallback style.
- Layers with source badge + UB-time stamp: khoroo risk (dots + approximate cells), districts, building-weighted heat, **REAL ger density**, **REAL unpaved roads** (access), stations (OSM-verified vs not), 3/5 km rings, hospitals, hydrants (honest *NO DATA*), sample incidents (DEMO), **animated live wind**, NASA FIRMS (server key), hillshade, 3D buildings.
- Khoroo panel: score ring, "Why this score?" (driver points that add up to the model), nearest station + ETA, live weather, **next-24 h trajectory**, tailored safety advice, 101 call button, **shareable PNG card**, AI explanation (grounded, server-side), professional 3-axis view for fire command.
- **Time slider**: "48 h" (REAL Open-Meteo hourly forecast per district) and "Season" (modelled), with play/pause and a city sparkline.
- Search: WAI-ARIA combobox, tolerant of typing without ү/ө, "Баянзүрх 5" style queries.
- Citizen 3-tap flow: first-visit card → *My location* (finds the containing khoroo) or *Search* → panel.
- Accessible **table view** of every khoroo value; WebGL-failure fallback.
- `RiskMap.tsx` 2 130 lines → 24 modules (`core/`, `layers/`, `controls/`, `panels/`, `hooks/`, `tactical/`).

### 3D tactical (Workstream 2) — new
- Terrain (Terrarium DEM, ×1.35) + sky/fog + extruded OSM buildings.
- Building-to-building **fire-spread simulation** on the real footprints around the khoroo's densest ger cell, driven by the live district wind; burning/burnt states via feature-state; ember glow; **extruded smoke plume** downwind.
- **OSRM road route** from the nearest station with ETA (straight-line fallback offline), animated.
- Camera presets (top / oblique / downwind), **orbit** mode (stops on user input), HUD with all assumptions, permanent SIMULATION label + 101 reminder; reduced-motion: no orbit, no camera flights.

### Data + ML (Workstream 3)
- Weather: hourly 48 h forecast added to the 9-point request (server + static fallback), retries with back-off, `?force=1` rate-limited (4/min/IP).
- `/api/firms` (NASA FIRMS VIIRS, 30-min cache, key server-only).
- **How it works** page: animated pipeline, data-source honesty table, model card, and an **ML lab** that trains on DEMO data in a **Web Worker** (≈1–2 s) and shows AUC/PR-AUC/Brier/ECE, CV mean ± sd, a reliability diagram and learned weights. See [docs/MODEL_CARD.md](docs/MODEL_CARD.md).

### UI / UX (Workstream 4)
- Design system v2 (`src/styles/design-system.css`): semantic colour tokens for light + dark, accessible risk scale (lightness-ordered; always paired with a text label), provenance badges, type scale, radii, elevation, motion durations, glass panels.
- New components use tokens only; risk colours unified across map, legend, panel, table and share card.

### Performance (Workstream 5)
- Map route: app code 276 kB → 123 kB (82 → 40 kB gz); MapLibre in its own long-cached `vendor-maplibre` chunk; ger grid lazy-loaded; `motion` split out (mobile menu chunk 135 kB → 10 kB).
- No per-move CPU work: layers update via `setData`/feature-state; hover uses a rAF-throttled DOM tooltip; wind particles pause when hidden; every listener/RAF/worker/timer is cleaned up.
- **CLS on mobile landing 0.347 → 0.001** (lazy sections had pushed the footer).
- Decorative fire backdrops: half-resolution canvas, 30 fps cap, no first-paint smooth scroll.

Measured with `scripts/perf.mjs` (headless Chromium, **software WebGL/canvas**, so absolute times are pessimistic — run Lighthouse on a real device for official numbers):

| Scenario | LCP | CLS | Long tasks during interaction |
|---|---|---|---|
| Landing, mobile, 4× CPU | 2.1 s | 0.001 | max 157 ms |
| Map, mobile, 4× CPU, 3 s camera move | 3.2 s | 0 | 0 tasks > 100 ms |
| Map, desktop, 3 s camera move | 0.8 s | 0 | 1 task (119 ms) |
| Landing, desktop | 3.3 s | 0 | one ~1.8 s task from the decorative backdrop in software rendering (0 with backdrop off) — see ROADMAP |

### Quality (Workstream 6)
- Tests: 67 → **78** unit/integration (geo/Voronoi/k-means, hourly parsing, time replay, risk explanations, fire spread, FIRMS, ML honesty) + **16 Playwright smoke runs** (load, real borders, search → panel, map click, 3D + tactical, ML lab, tour; desktop and 360 px with a no-horizontal-scroll check).
- CI: typecheck → tests → build → e2e.
- Security: CSP extended for the WebGL map (`worker-src blob:`, tile hosts), FIRMS key server-side only, forced weather refresh throttled.

### Wow features (Workstream 7)
- **Presentation mode** (▶ Танилцуулга or `/?tour=1`): 7-step, ~2-minute guided tour that drives the real app — map → khoroo → 48 h → 3D simulation with orbit → honest ML → 101/105. Pausable, keyboard controlled.
- **How it works** page with animated pipeline + ML lab.
- **Shareable khoroo risk card** (PNG, native share sheet on phones).
- **Offline PWA**: tiles, fonts and DEM cached (capped), last-known weather/model status served offline and re-labelled STALE.

### Removed (dead code)
Leaflet, `Tactical3DOverlay`, `Tactical3DHud`, `ThermalHeatLayer` + worker, `AreaAnalysisPanel` (its AI card was extracted), `osmVectorBuildings`, `tactical3dData`, the CPU heat-raster helpers in `riskEngine`, and their tests; `@mapbox/vector-tile`, `pbf`.

# ISSUES — v2.2 walkthrough (2026-11-28)

Three personas walked through the running app (v2.1.0, `npm run dev`, desktop 1440 px + mobile 360 px, light + dark).
Each row says **where** it hurts and **what done looks like**. Fixed in P0 → P3 order; status is updated at the bottom of each batch.

Personas
- **A — Citizen on a phone** (360 px, slow 4G, first visit, wants "how risky is my place and how fast can help come?")
- **B — Fire officer on a laptop** (1440 px, plans a drill, wants distances, alternatives and honest uncertainty)
- **C — Teacher at a projector** (presentation mode, wants it to look polished and to never mislead students)

## P0 — the core question is not answered

| # | Persona | Issue | Done when |
|---|---|---|---|
| P0-1 | A B | **"How far is the fire station from here?" has no clear answer.** The tactical HUD shows one small line `9.6 km · ~22 min`; the area panel shows one `~km · ~min` row. No straight-line vs road distance, no 2nd/3rd station, no hospital. | A response card shows the giant km figure, the station name, a time range, and the 2nd and 3rd stations with straight-line and road km. |
| P0-2 | B | **ETA is a false-precision single number** (`22.4 min`) and ignores rush hour and winter roads, which are the conditions that matter in UB. | ETA is a range (`8–12 min`) and widens for rush hour (08–10, 17–20 UB time) and Nov–Mar roads; the factors are named in the card. |
| P0-3 | A | **Distance is measured from the khoroo centre, not from where I am.** A GPS fix or a map click only selects the khoroo and then the exact point is thrown away. | GPS, map click, search and khoroo selection all set a *point*. The card says which one it is ("your location", "clicked point", "khoroo centre"). |
| P0-4 | A B C | **The route on the map has no distance on it** (screenshot: ГОУ-34 → incident). You have to look away to the HUD. | The route line carries a km label at its midpoint and draws itself in once (about 0.9 s, skipped with reduced motion). |
| P0-5 | B | **Road distance mixes real and estimated without saying so.** OSRM is called automatically, and the offline fallback is only explained in fine print. | Road km comes from OSRM only when the user taps it, and the result is cached. Otherwise it is straight × 1.35, labelled ESTIMATED. Every figure carries REAL / ESTIMATED / straight-line, plus the note "In an emergency call 101, this is not dispatch". |

## P1 — install, update, trust

| # | Persona | Issue | Done when |
|---|---|---|---|
| P1-1 | A | **Install is hidden** (a footer button only). There is no prompt after the user has shown interest, and iOS users get no instructions. | A small glass install prompt appears after real engagement (a selected area or 45 s of use), can be dismissed for 14 days, and has an iOS "Share → Add to Home Screen" variant. |
| P1-2 | A | **A new deploy can break an open tab.** The SW calls `skipWaiting()` on install and deletes the old shell cache, so a tab still on the old `index.html` can request lazy chunks that no longer exist. | The new SW waits. A toast says "New version — refresh" and refresh posts `SKIP_WAITING`, then the page reloads once on `controllerchange`. The bumped version is v5. |
| P1-3 | A | **Offline shows the app shell but no explicit offline state for the map.** | An offline banner says "Offline — last known risk from <time>". The STALE labelling already exists in the SW; it gets surfaced in the UI. |
| P1-4 | A | **Theme colour is navy in light mode**, so the status bar does not match. | `theme-color` meta tags per `prefers-color-scheme`, kept in sync with the in-app theme toggle. |
| P1-5 | B C | **No sense of freshness.** Stamps are static text, so nothing tells you the weather is live. | A live pulse reads "updated N min ago", ticking every 30 s, and turns amber when older than 30 min. |
| P1-6 | A | **The hydrant layer is silently empty** (OSM has 0 hydrants for UB). | The response card says "Hydrants: no open data (OSM has 0 for UB)" instead of hiding the row. |
| P1-7 | B | **Ger road access is not shown next to response time**, although narrow ger lanes are the main delay. | The card shows the khoroo road-access grade, labelled MODELLED, with a plain-language note. |

## P2 — visual richness (CSS-only, AA, colour-blind safe)

| # | Persona | Issue | Done when |
|---|---|---|---|
| P2-1 | C | The palette is mostly one hue per theme, and bento cards look flat next to each other. | There are warm (ember → amber → gold) and cool (night → blue → teal) ramps as tokens, with gradient borders on glass and bento cards. |
| P2-2 | C | Landing sections pop in with no transition. | Sections reveal on scroll (opacity and transform only, `IntersectionObserver`, off with reduced motion). |
| P2-3 | A C | There is no continuous risk scale anywhere. Legends are 4 discrete swatches only. | A risk gradient bar with tick labels and level words, so meaning does not depend on colour. |
| P2-4 | C | Headline and key numbers are static. | Gradient headline text, count-ups on the giant numbers, and a soft hover lift and tilt on bento cards (pointer devices only). |
| P2-5 | C | Background is a flat colour behind the glass. | Mesh and radial glows on a pseudo-element, static (no animation), dimmed in light mode. |

## P3 — measurement and polish

| # | Issue | Done when |
|---|---|---|
| P3-1 | Lighthouse was never run (the CI box has only software GL). | Lighthouse runs against the prod build on landing (mobile preset) and scores are recorded. The map page is documented as GPU-bound. |
| P3-2 | Bundle size before and after is not tracked per round. | The build output is compared and the table goes in CHANGELOG. |
| P3-3 | OSRM public demo server: fair-use only, no SLA. | Calls happen only on tap, one in flight, cached per station and point, with a 7 s timeout and a labelled fallback. Documented in DATA.md. |

## Status (2026-11-28, end of v2.2)
| # | Status | Evidence |
|---|---|---|
| P0-1 | ✅ | Response card: giant km, ETA range, 3 stations (code + name), hospital, hydrants, access — `docs/screenshots/v22/after-resp-*.png` |
| P0-2 | ✅ | `src/utils/response.ts` + 4 unit tests (UB-time rush/winter windows, range widening, sorting, midpoint) |
| P0-3 | ✅ | GPS / click / khoroo / district point kinds; e2e asserts "Сонгосон цэг" after a map click |
| P0-4 | ✅ | km label on the 2D response line and on the 3D tactical route; OSRM road line draws itself in once (0.9 s, line-gradient) — `after-tactical-route.png` |
| P0-5 | ✅ | OSRM only on tap (or on opening a 3D scenario), bounded 7 s, cached; REAL/ESTIMATED badges; "101 — not dispatch" note |
| P1-1 | ✅ | `InstallPrompt` (engagement-gated, 14-day snooze, iOS variant) — `scripts/pwa-check.mjs` |
| P1-2 | ✅ | SW v5 waits; toast → SKIP_WAITING → one reload — verified by `pwa-check.mjs` (new SW observed in `waiting`) |
| P1-3 | ✅ | Offline banner with "last-known risk (N min ago)" — `after-pwa-offline.png` |
| P1-4 | ✅ | `theme-color` follows the in-app theme (#F3F5F9 / #070B16) at boot and on toggle |
| P1-5 | ✅ | "N мин өмнө" next to LIVE on the landing hero and the map weather chip; amber after 30 min |
| P1-6 | ✅ | Hydrant row "no open data (OSM has 0)" |
| P1-7 | ✅ | Road-access row (MODELLED) + "narrow lanes +N min" chip |
| P2-1 | ✅ | Warm/cool tokens, gradient hairlines on bento / response card / toasts |
| P2-2 | ✅ | `useReveal` on landing sections (IO, opacity/transform, off for reduced motion, never hides content without JS) |
| P2-3 | ✅ | `RiskScaleBar` on hero, area panel, legend (numbers + words, not colour-only) |
| P2-4 | ✅ | Count-up km, gradient km/headline, perspective lift on hover-capable devices only |
| P2-5 | ✅ | Static `.fw-mesh` glows (no animation) |
| P3-1 | ✅ landing / ⚠️ map | `scripts/lighthouse.mjs` (Lighthouse 12.8.2). Landing mobile 93–95 and desktop 100. Map desktop 96, map mobile 65–66 (was 46–48, before that 28) after lazy-loading MapLibre. The rest is the engine's own start-up in software WebGL under 4× CPU throttling. a11y, best practices and SEO are 100 on all 4 pages. See CHANGELOG |
| P3-2 | ✅ | Bundle table in CHANGELOG 2.2.0 |
| P3-3 | ✅ | Documented in `docs/DATA.md` |

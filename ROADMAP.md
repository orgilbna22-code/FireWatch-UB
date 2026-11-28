# Roadmap

Ideas ranked by **impact ÷ effort**. ✅ = shipped in 2.0.0.

## Shipped in 2.0.0
| Idea | Impact | Effort |
|---|---|---|
| ✅ Real OSM district borders, stations, hospitals, ger/building grid | ★★★★★ | M |
| ✅ MapLibre map: dot-matrix risk, time slider (48 h real forecast), wind, layers with badges | ★★★★★ | L |
| ✅ 3D tactical: terrain, OSM buildings, fire-spread simulation, OSRM route, smoke plume, orbit | ★★★★★ | L |
| ✅ "Why this score?" driver breakdown + tailored advice + 3-tap citizen flow | ★★★★ | S |
| ✅ ML honesty: leakage fix, proper calibration split, spatial-temporal CV, demo-only ML lab in a worker | ★★★★ | M |
| ✅ Presentation mode (2-min guided tour) | ★★★★ | S |
| ✅ How-it-works page + model card | ★★★ | S |
| ✅ Shareable khoroo risk card (PNG) | ★★★ | S |
| ✅ Offline PWA with last-known data (labelled stale) | ★★★ | S |
| ✅ Accessible table view, keyboard combobox, reduced motion | ★★★ | S |

## Next (ranked)
| # | Idea | Why | Impact | Effort |
|---|---|---|---|---|
| 1 | ✅ **Backdrop animation off by default on low-power devices** (shipped: ≤4 cores, ≤4 GB, Save-Data or reduced motion) — next: CSS-only variant | Removes the only remaining long task on weak devices | ★★★ | XS |
| 2 | **Winter smoke / heating-season story view** for ger districts (scrollytelling over the map: stove hours, inversion, wind) | Strong teaching narrative; data already in place (hourly forecast + ger grid + terrain) | ★★★★ | M |
| 3 | **Household fire-safety checklist with progress** inside the khoroo panel (reuse `PersonalPortal` audit) | Turns risk into action; measurable | ★★★★ | S |
| 4 | Deep links `#map/<khoroo-id>` + QR codes on the share card | Shareable, posters in khoroo offices | ★★★ | S |
| 5 | Re-skin the remaining legacy pages (dashboard, districts, reports) on design-system tokens; remove `.dark .bg-white` override layer | Visual consistency, simpler dark mode | ★★★ | M |
| 6 | Self-hosted OSRM + vector tiles (Docker) | Removes dependency on public demo servers for a pilot | ★★★ | M |
| 7 | Split `ubGeoData` reference data so the landing bundle drops ~40 kB | LCP on slow phones | ★★ | S |
| 8 | Wind-aware smoke on the city map (not just in the 3D scene) using the hourly forecast + DEM valley | Air-quality cross-use | ★★★ | M |
| 9 | axe-core accessibility checks in CI | Prevents a11y regressions | ★★ | XS |
| 10 | Russian/Kazakh UI strings | Bayan-Ölgii residents in UB, diplomats | ★ | S |

## What real data / an agency partnership would unlock
| Partner & data | Unlocks |
|---|---|
| **NEMA / ОБЕГ** incident log (date, khoroo, cause, response time) via the existing CSV import | Real model training → calibrated **probabilities** unlock automatically when the gate passes; real "historical incidents" layer; validation of the index weights |
| **NEMA / УСУГ** hydrant inventory | Replaces the DEMO hydrant term; real "nearest working hydrant" in the 3D scene |
| **NEMA** live station status & fleet | Real fleet numbers; ETA from actual apparatus speeds instead of passenger-car OSRM |
| **NSO / ҮСХ** khoroo population & heating type | Replaces reference population and ger share; enables per-capita rates |
| **Capital City GIS** official khoroo boundaries | Replaces approximate Voronoi cells |
| **NAMEM / ЦУОШГ** station observations + inversion soundings | Better winter smoke & stagnation modelling than reanalysis |
| **Khoroo offices** | Distribution of share cards/posters; feedback loop on advice |

## Known limitations (kept visible in the UI)
Approximate khoroo cells · reference population · no hydrant data · simulation is not a fire-behaviour model · OSRM ETA is a car estimate · no real ML yet.

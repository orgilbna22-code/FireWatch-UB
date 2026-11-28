# FIREWATCH UB — Data sources, licences & provenance

Every number in the UI carries one of these badges:

| Badge | Meaning |
|---|---|
| **REAL / БОДИТ** | Taken from an external open source without modification (or a count/aggregate of it). |
| **MODELLED / ЗАГВАР** | Computed by FIREWATCH from real + reference inputs with a documented formula. |
| **DEMO / ЖИШЭЭ** | Illustrative placeholder. Never used to train a "real" model; replaced when real data exists. |
| **SIMULATION / СИМУЛЯЦ** | Output of the 3D training scenario. Never a live incident. |
| **NO DATA / ӨГӨГДӨЛГҮЙ** | The layer exists but no open data is available (shown honestly instead of faked). |

All sources below were **verified working on 2026-11-27** (see `AUDIT_REPORT.md` §4).

## 1. Real external sources

| Source | What we use | Where in code | Licence / terms | Update cadence |
|---|---|---|---|---|
| OpenStreetMap via **Nominatim** lookup | Boundaries of the 9 districts (relations 14669140–14669148, `admin_level=6`) | `scripts/build-geodata.mjs` → `src/data/geo/ubDistricts.json` | © OpenStreetMap contributors, **ODbL 1.0** | Re-run `npm run geodata` (borders change rarely) |
| OpenStreetMap via **Overpass API** | 12 fire stations (`amenity=fire_station`, 3 mis-tagged companies + 1 boiler house removed), 116 hospitals | `src/data/geo/ubPois.json` | ODbL 1.0 | `npm run geodata` (monthly is plenty) |
| OpenStreetMap via **Overpass API** | Ger density grid: 35 175 `building=ger|yurt` and 320 444 buildings counted into 3 713 cells of ~450 m | `src/data/geo/ubGerGrid.json` | ODbL 1.0 | `npm run geodata` (quarterly) |
| OpenStreetMap | Fire hydrants (`emergency=fire_hydrant`) — **0 mapped in UB** | layer shown as *NO DATA* | — | — |
| OpenStreetMap | Khoroo boundaries — **none mapped** → we use approximate Voronoi cells (labelled) | `src/utils/geo.ts` | — | — |
| **Open-Meteo** Forecast API | Current weather + next 48 h hourly + 10 past days daily, one point per district (9 points, one batched request) | `src/server/weatherService.ts`, `src/hooks/liveWeather.ts`, `src/utils/hourlyForecast.ts` | CC BY 4.0, free for non-commercial use | Server cache 10 min; client refresh 10 min; retry 20 s → 60 s → 180 s |
| Open-Meteo **Archive** API | Historical daily weather joined to real incidents (ML features) | `syncHistoricalWeatherForRealIncidents` | CC BY 4.0 | On import |
| **OpenFreeMap** | Vector tiles (OpenMapTiles schema) incl. `building.render_height` and `transportation.surface` | `src/components/map/mapTheme.ts` | OpenMapTiles + ODbL | Weekly upstream |
| **Mapzen / Tilezen Terrarium** DEM (AWS Open Data) | Terrain + hillshade for the UB valley | `TERRAIN_SOURCE` in `mapTheme.ts` | Various open DEMs (attribution shown) | Static |
| **Esri World Imagery** | Satellite basemap (optional) | `mapTheme.ts` | Esri terms of use, attribution shown | Esri |
| **OSRM** public demo server | Road **distance** + route line from a station: (a) automatically when a 3D scenario is opened, (b) in the response card only when the user taps "Замаар хэмжих". One request at a time, 7 s timeout, cached per station + point for the session; failure → straight × 1.35 labelled ESTIMATED | `src/components/map/tactical/routing.ts`, `hooks/useResponsePlan.ts` | OSRM demo usage policy (light use only) — self-host for production | On demand |
| **NASA FIRMS** (VIIRS S-NPP NRT) | Satellite active-fire hotspots, last 48 h | `src/server/firms.ts`, `GET /api/firms` | Free; requires `FIRMS_MAP_KEY` (server env only) | 30-min server cache |

## 2. Modelled values (documented formulas)

| Value | Formula / method | Code |
|---|---|---|
| Khoroo centre (for 172 non-curated khoroos) | Building-weighted k-means over the REAL OSM grid inside the REAL district boundary; curated centres fixed | `src/data/khorooPlacement.ts`, `scripts/build-khoroo-anchors.ts` |
| Khoroo ger share | District reference value ± the khoroo's deviation from the district's OSM ger-building share | `src/data/ubKhorooGenerated.ts` |
| Khoroo population | District remainder split by OSM building count | same |
| Response time (min) | 1.5 min turnout + straight line × 1.35 ÷ 28 km/h + access penalty, from the nearest **OSM** station | `modelResponseMinutes` |
| Khoroo risk index (0–100) | 0.34 ger + 0.20 access + 0.18 hydrant gap + 0.16 response delay + 0.12 population, anchored 35 % to the district index; ± live fire-weather term | `computeSynthesizedKhorooScore`, `computeKhorooDynamicRisk` |
| District risk index | 6-factor MCDA (`DEFAULT_MODEL_WEIGHTS`) | `computeWeightedDistrictRisk` |
| Fire-weather index | 62 % ignition receptivity (RH deficit, drought days, drying, rain) + 38 % spread potential (wind, gusts, dryness) | `computeFireWeatherBreakdown` |
| 48 h risk replay | Hourly FWI from the REAL forecast → same khoroo formula; + up to 5 pts for ger-heavy khoroos during stove hours (05–08, 18–23) in Oct–Apr | `src/utils/riskTimeline.ts` |
| Seasonal replay | Monthly calendar shift × ger sensitivity | same |

## 3. Demo / reference values (clearly labelled)

| Dataset | Why it is still demo |
|---|---|
| District population, area, ger %, incident counts (`RAW_DISTRICTS`) | NSO 1212.mn has no stable keyless JSON API that we could verify; values are reference figures |
| 32 curated khoroo profiles | Hand-authored estimates from the original prototype |
| Fire-station vehicles / personnel | No public NEMA dataset; `fleetDataOrigin: 'demo'` (OSM-only stations show "unknown") |
| Hydrant counts per khoroo | OSM has 0 hydrants; deterministic placeholder, explicitly DEMO in the "Why?" breakdown |
| 12 historical incidents | Illustration; `isDemo: true`, `dataOrigin: 'demo'` — excluded from ML by `validateRealIncidentRow` and tested in `mlHonesty.test.ts` |
| ML lab sandbox | Synthetic fires from a published hidden rule (`HIDDEN_TRUTH`), runs only in the browser worker |

## 4. Refreshing the data

```bash
npm run geodata                       # districts + POIs + ger grid (≈2–5 min, Overpass)
npx tsx scripts/build-khoroo-anchors.ts  # re-place khoroo centres from the new grid
npm test                              # verifies every khoroo is inside its real district
```

If public Overpass mirrors are busy, set `OVERPASS_URL` to another mirror.

## 5. What real partnership data would replace

| Partner | Data | Replaces |
|---|---|---|
| NEMA / ОБЕГ | Incident log (date, khoroo, cause, response time) via the existing CSV import | Demo incidents; unlocks the calibrated ML probabilities |
| NEMA / УСУГ | Hydrant locations + status | Hydrant DEMO term |
| NSO / ҮСХ | Khoroo population & household type | Reference population and ger share |
| Capital city GIS | Official khoroo boundaries | Approximate Voronoi cells |

## Response distance & time (v2.2)
| Figure | Badge | How |
|---|---|---|
| Station / hospital position | REAL | OSM `amenity=fire_station` / `amenity=hospital`, baked at build time |
| Straight-line km | REAL geometry | Haversine from the selected point (GPS fix, clicked point, khoroo or district centre — the card says which) |
| Road km | REAL (OSRM) or ESTIMATED | OSRM on tap; otherwise straight × 1.35 |
| Arrival time | ESTIMATED (always) | `src/utils/response.ts`: 28 km/h urban emergency speed, × 0.7 in rush hour (08–10, 17–20 UB time), × 0.85 Nov–Mar; band = 1 min + 0.8 × drive … 2 min + 1.25 × drive; + modelled ger-lane access penalty (0 / 0.5 / 1.5 / 3 min). Shown as a range, never a single number. **Not dispatch — call 101.** |
| Hydrants | NO DATA | OSM has 0 `emergency=fire_hydrant` nodes for UB; shown as "no open data" rather than hidden |

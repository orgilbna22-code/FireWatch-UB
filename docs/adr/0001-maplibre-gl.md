# ADR 0001 — Replace Leaflet + canvas pseudo-3D with MapLibre GL JS

- **Status:** accepted (2026-11-27)
- **Deciders:** project maintainer
- **Context owner:** map workstream

## Context

The map is the product. The previous implementation combined:

- **Leaflet 1.9** raster maps with DOM markers rebuilt on every state change,
- a **CPU heat raster** recomputed in a Web Worker and blitted to a canvas on every pan/zoom,
- a **2 300-line canvas "pseudo-3D"** overlay (`Tactical3DOverlay`) that redrew projected building boxes on every move, with no real pitch, rotation or terrain.

Requirements: real 3D (extruded buildings, terrain for the UB valley), smooth 50+ fps interaction on mid-range laptops, graceful mobile degradation, data-driven styling, offline-friendly, keyless tile sources.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Keep Leaflet, optimise | Zero migration risk | No real 3D; DOM markers do not scale; pseudo-3D stays hacky |
| **MapLibre GL JS 6** | GPU rendering; native `fill-extrusion`, `heatmap`, `hillshade`, raster-DEM terrain, sky/fog; pitch & bearing; feature-state; vector tiles; BSD licence; keyless OpenFreeMap styles | ~300 kB gz engine; WebGL required |
| deck.gl on top of MapLibre | Very powerful 3D layers | Second large dependency; overkill for our layer count |
| CesiumJS | True globe, 3D tiles | Heavy (MBs), Ion token for most content, steep learning curve |

## Decision

Adopt **MapLibre GL JS 6** with:

- **OpenFreeMap** styles (`dark` = tactical, `positron`, `liberty`) + Esri imagery as an optional raster style; overridable via `VITE_MAP_STYLE_BASE`.
- **Terrarium DEM** (AWS Open Data) for terrain + hillshade.
- All FIREWATCH layers as GeoJSON sources updated with `setData` and styled with expressions; selection/hover via `feature-state` (no layer rebuilds).
- The engine in its own `vendor-maplibre` chunk, loaded only on the map route.
- The worker URL set explicitly (`setWorkerUrl` + `?url` import) so Vite bundles it.

## Consequences

- **Positive:** real 3D tactical scenes on real OSM buildings; GPU heatmap; no per-move CPU work; map code split from 6 files totalling ~5 000 lines (RiskMap 2 130, Tactical3DOverlay 1 150, AreaAnalysisPanel 836, ThermalHeatLayer + worker 780…) into 24 focused modules; the two over 400 lines are justified: `overlays.ts` (~660 lines of declarative layer specs, no logic) and `RiskMap.tsx` (~570 lines, mostly JSX wiring of the other modules).
- **Negative:** WebGL is required — mitigated by a WebGL-failure card that opens the accessible table view; basemap provider outage — mitigated by an offline fallback style and a service-worker tile cache.
- **Neutral:** CSP extended with `worker-src blob:` and tile hosts in `connect-src`.

## Feature parity checklist

| Old feature | New implementation |
|---|---|
| District/khoroo choropleth | Real OSM district borders + Voronoi khoroo cells + settlement dot-matrix |
| Thermal heat layer | GPU `heatmap` weighted by REAL building density |
| Station markers + 3/5 km buffers | Canvas-drawn icons (OSM-verified vs unverified) + coverage rings |
| Incidents | `circle` layer (DEMO badge) |
| Search | WAI-ARIA combobox with Mongolian-Cyrillic-tolerant matching |
| Geolocate → district | Geolocate → containing khoroo cell → panel |
| 3D tactical (pseudo) | Terrain + extruded OSM buildings + building-level fire-spread simulation + OSRM route + smoke plume |
| Basemap switcher | 4 styles, persisted per viewer |

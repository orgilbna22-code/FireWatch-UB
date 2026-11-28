#!/usr/bin/env node
/**
 * Fetches REAL open geodata for Ulaanbaatar from OpenStreetMap and bakes it
 * into small static JSON files under src/data/geo/ so the app works offline.
 *
 *   node scripts/build-geodata.mjs            # fetch everything
 *   node scripts/build-geodata.mjs --skip-grid # skip the heavy building grid
 *
 * Sources (all © OpenStreetMap contributors, ODbL 1.0):
 *   - Nominatim lookup  → 9 district boundary polygons (admin_level=6)
 *   - Overpass API      → fire stations, hospitals, ger + all building centroids
 *
 * The script never invents values: if a request fails it exits non-zero and
 * leaves the previously committed files untouched.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'src', 'data', 'geo');
const UA = 'firewatch-ub-geodata/1.0 (open-source school project)';
// Override with OVERPASS_URL=… if all public mirrors are busy.
const OVERPASS_ENDPOINTS = [
  ...(process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []),
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const SKIP_GRID = process.argv.includes('--skip-grid');
const GRID_ONLY = process.argv.includes('--grid-only');

/** OSM relation id → app district id */
const DISTRICT_RELATIONS = {
  14669140: 'baganuur',
  14669141: 'bagakhangai',
  14669142: 'nalaikh',
  14669143: 'bayanzurkh',
  14669144: 'sukhbaatar',
  14669145: 'chingeltei',
  14669146: 'bayangol',
  14669147: 'songinokhairkhan',
  14669148: 'khan-uul',
};

/** Grid used for the ger-density layer (~445 m × ~447 m at UB latitude). */
export const GRID = { dLat: 0.004, dLng: 0.006, south: 47.6, west: 106.3 };

const round = (v, p = 5) => Math.round(v * 10 ** p) / 10 ** p;

async function fetchJson(url, init = {}, tries = 2, timeoutMs = 180_000) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'User-Agent': UA, ...(init.headers || {}) },
      });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
  throw lastErr;
}

async function overpass(query) {
  let lastErr;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      return await fetchJson(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
      });
    } catch (err) {
      lastErr = err;
      console.warn(`  ! ${endpoint} failed (${err.message}), trying next mirror…`);
    }
  }
  throw lastErr;
}

const UB_AREA = 'area["name:en"="Ulaanbaatar"]["admin_level"="4"]->.ub;';

async function buildDistricts() {
  const ids = Object.keys(DISTRICT_RELATIONS).map((id) => `R${id}`).join(',');
  const url = `https://nominatim.openstreetmap.org/lookup?osm_ids=${ids}&format=geojson&polygon_geojson=1&polygon_threshold=0.0004`;
  const fc = await fetchJson(url);
  const features = fc.features.map((f) => {
    const id = DISTRICT_RELATIONS[f.properties.osm_id];
    if (!id) throw new Error(`Unknown relation ${f.properties.osm_id}`);
    const roundRing = (ring) => ring.map(([x, y]) => [round(x), round(y)]);
    const g = f.geometry;
    const coordinates =
      g.type === 'Polygon' ? g.coordinates.map(roundRing) : g.coordinates.map((p) => p.map(roundRing));
    return {
      type: 'Feature',
      id,
      properties: { id, osmRelation: f.properties.osm_id, nameMn: f.properties.name.split(' ')[0] },
      geometry: { type: g.type, coordinates },
    };
  });
  if (features.length !== 9) throw new Error(`Expected 9 districts, got ${features.length}`);
  return { type: 'FeatureCollection', features };
}

function isLikelyRealStation(tags) {
  const name = `${tags.name || ''} ${tags['name:en'] || ''}`.toLowerCase();
  // Exclude mis-tagged private companies / boiler houses seen in the raw data.
  if (/ххк|llc|зуух/.test(name)) return false;
  return true;
}

async function buildPois() {
  const q = `[out:json][timeout:90];${UB_AREA}(nwr(area.ub)["amenity"="fire_station"];nwr(area.ub)["amenity"="hospital"];);out center tags;`;
  const json = await overpass(q);
  const stations = [];
  const hospitals = [];
  for (const e of json.elements) {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const base = {
      osmId: `${e.type}/${e.id}`,
      lat: round(lat),
      lng: round(lng),
      name: e.tags.name || null,
      nameEn: e.tags['name:en'] || null,
    };
    if (e.tags.amenity === 'fire_station') {
      if (!isLikelyRealStation(e.tags)) continue;
      const num = /(\d{1,3})/.exec(e.tags.name || e.tags.ref || '');
      stations.push({ ...base, unitNumber: num ? Number(num[1]) : null });
    } else if (e.tags.amenity === 'hospital') {
      hospitals.push(base);
    }
  }
  stations.sort((a, b) => (a.unitNumber ?? 999) - (b.unitNumber ?? 999));
  hospitals.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return { stations, hospitals };
}

async function buildGerGrid() {
  const cellKey = (lat, lng) =>
    `${Math.floor((lat - GRID.south) / GRID.dLat)}:${Math.floor((lng - GRID.west) / GRID.dLng)}`;
  const cells = new Map();
  const add = (lat, lng, field) => {
    const k = cellKey(lat, lng);
    let c = cells.get(k);
    if (!c) {
      c = { ger: 0, all: 0 };
      cells.set(k, c);
    }
    c[field] += 1;
  };

  // Bounding-box tiles are far cheaper for Overpass than one big area query.
  // Together they cover every built-up part of the capital (core city + the
  // three satellite districts); rural slopes outside them have ~no buildings.
  const TILES = [
    [47.78, 106.55, 47.9, 106.85],
    [47.78, 106.85, 47.9, 107.25],
    [47.9, 106.55, 47.97, 106.85],
    [47.9, 106.85, 47.97, 107.05],
    [47.9, 107.05, 47.97, 107.25],
    [47.97, 106.55, 48.12, 106.85],
    [47.97, 106.85, 48.12, 107.25],
    [47.68, 107.15, 47.85, 107.45], // Nalaikh
    [47.7, 108.2, 47.85, 108.5], // Baganuur
    [47.28, 107.38, 47.42, 107.56], // Bagakhangai
  ];
  let gerTotal = 0;
  let allTotal = 0;
  for (const [s, w, n, e] of TILES) {
    const bbox = `${s},${w},${n},${e}`;
    const gers = await overpass(`[out:json][timeout:120];way["building"~"^(ger|yurt)$"](${bbox});out ids center qt;`);
    for (const el of gers.elements) if (el.center) add(el.center.lat, el.center.lon, 'ger');
    await new Promise((r) => setTimeout(r, 1200));
    const all = await overpass(`[out:json][timeout:180];way["building"](${bbox});out ids center qt;`);
    for (const el of all.elements) if (el.center) add(el.center.lat, el.center.lon, 'all');
    gerTotal += gers.elements.length;
    allTotal += all.elements.length;
    console.log(`  · tile ${bbox}: ${gers.elements.length} gers / ${all.elements.length} buildings`);
    await new Promise((r) => setTimeout(r, 1200));
  }
  const gers = { elements: { length: gerTotal } };
  const all = { elements: { length: allTotal } };

  const out = [];
  for (const [k, c] of cells) {
    const [r, col] = k.split(':').map(Number);
    if (c.all < 3) continue; // drop near-empty cells to keep the file small
    out.push([r, col, c.ger, c.all]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return {
    grid: GRID,
    fields: ['row', 'col', 'gerCount', 'buildingCount'],
    totals: { gers: gers.elements.length, buildings: all.elements.length },
    cells: out,
  };
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const fetchedAt = new Date().toISOString();
  const meta = {
    fetchedAt,
    license: 'ODbL 1.0',
    attribution: '© OpenStreetMap contributors',
  };

  if (!GRID_ONLY) {
  console.log('Districts (Nominatim)…');
  const districts = await buildDistricts();
  await writeFile(
    path.join(OUT_DIR, 'ubDistricts.json'),
    JSON.stringify({ meta: { ...meta, source: 'OSM via Nominatim lookup' }, ...districts })
  );

  await new Promise((r) => setTimeout(r, 1500));
  console.log('POIs (Overpass)…');
  const pois = await buildPois();
  await writeFile(
    path.join(OUT_DIR, 'ubPois.json'),
    JSON.stringify({ meta: { ...meta, source: 'OSM via Overpass API' }, ...pois })
  );
  console.log(`  ${pois.stations.length} fire stations, ${pois.hospitals.length} hospitals`);

  }
  if (!SKIP_GRID) {
    console.log('Ger density grid (Overpass)…');
    const grid = await buildGerGrid();
    await writeFile(
      path.join(OUT_DIR, 'ubGerGrid.json'),
      JSON.stringify({ meta: { ...meta, source: 'OSM via Overpass API (building=ger|yurt vs all buildings)' }, ...grid })
    );
    console.log(`  ${grid.cells.length} grid cells`);
  }
  console.log('Done →', path.relative(ROOT, OUT_DIR));
}

main().catch((err) => {
  console.error('build-geodata failed:', err.message);
  process.exit(1);
});

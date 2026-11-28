/**
 * Builds src/data/geo/ubKhorooAnchors.json from the REAL OSM building grid.
 *   npx tsx scripts/build-khoroo-anchors.ts
 * Run after `npm run geodata`. Deterministic: same inputs → same output.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeKhoroosForDistrict, type GridCell, type GridSpec, type KhorooAnchor } from '../src/data/khorooPlacement.ts';
import { districtOuterRing } from '../src/data/geo/index.ts';
import { UB_KHOROOS_CURATED } from '../src/data/ubKhorooData.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Official khoroo counts per district used throughout the app (sum = 204). */
const KHOROO_COUNTS: Record<string, number> = {
  bayanzurkh: 43,
  songinokhairkhan: 43,
  chingeltei: 24,
  sukhbaatar: 20,
  'khan-uul': 25,
  bayangol: 34,
  nalaikh: 8,
  baganuur: 5,
  bagakhangai: 2,
};

const gridJson = JSON.parse(await readFile(path.join(ROOT, 'src/data/geo/ubGerGrid.json'), 'utf8')) as {
  grid: GridSpec;
  cells: GridCell[];
};

const anchors: KhorooAnchor[] = [];
for (const [districtId, khoroosCount] of Object.entries(KHOROO_COUNTS)) {
  const ring = districtOuterRing(districtId);
  if (!ring) throw new Error(`No OSM boundary for ${districtId}`);
  const fixed = UB_KHOROOS_CURATED.filter((k) => k.districtId === districtId).map((k) => ({
    khorooNumber: k.khorooNumber,
    center: [k.center[1], k.center[0]] as [number, number],
  }));
  const placed = placeKhoroosForDistrict({ districtId, ring, khoroosCount, fixed }, gridJson.grid, gridJson.cells);
  if (placed.length !== khoroosCount) {
    throw new Error(`${districtId}: placed ${placed.length} of ${khoroosCount}`);
  }
  anchors.push(...placed);
  const b = placed.reduce((s, a) => s + a.osmBuildings, 0);
  const g = placed.reduce((s, a) => s + a.osmGers, 0);
  console.log(`${districtId.padEnd(18)} ${String(khoroosCount).padStart(2)} khoroos · ${b} OSM buildings · ${g} gers`);
}

await writeFile(
  path.join(ROOT, 'src/data/geo/ubKhorooAnchors.json'),
  JSON.stringify({
    meta: {
      generatedAt: new Date().toISOString(),
      method: 'building-weighted k-means on the OSM building grid; curated khoroo centres fixed',
      source: 'derived from © OpenStreetMap contributors (ODbL 1.0)',
      approximate: true,
    },
    anchors,
  })
);
console.log(`wrote ${anchors.length} anchors`);

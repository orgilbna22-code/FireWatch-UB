/** Times the map-data builders that run on the main thread when the map opens (node, 1× CPU). */
import { readFileSync } from 'node:fs';
import { UB_KHOROOS, UB_DISTRICTS } from '../src/data/ubGeoData.ts';
import {
  computeKhorooCells,
  buildKhorooCellsFC,
  buildSettlementFC,
  assignCellsToKhoroos,
  buildDistrictsFC,
  buildKhorooPointsFC,
} from '../src/components/map/core/mapData.ts';

const t = (label: string, fn: () => unknown) => {
  const a = performance.now();
  const r = fn();
  console.log(`${(performance.now() - a).toFixed(1).padStart(8)} ms  ${label}`);
  return r;
};
const grid = JSON.parse(readFileSync(new URL('../src/data/geo/ubGerGrid.json', import.meta.url), 'utf8'));
const cells = t('computeKhorooCells (Voronoi, 204)', () => computeKhorooCells(UB_KHOROOS)) as Map<string, unknown>;
t('buildKhorooCellsFC', () => buildKhorooCellsFC(cells as never, UB_KHOROOS as never));
const owners = t('assignCellsToKhoroos (3713 cells)', () => assignCellsToKhoroos(grid, UB_KHOROOS as never)) as Int32Array;
t('buildSettlementFC', () => buildSettlementFC(grid, UB_KHOROOS as never, owners, new Map()));
t('buildDistrictsFC', () => buildDistrictsFC(UB_DISTRICTS as never, true));
t('buildKhorooPointsFC', () => buildKhorooPointsFC(UB_KHOROOS as never));

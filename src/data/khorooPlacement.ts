/**
 * Places khoroo centres where people actually live.
 *
 * OSM has no khoroo boundaries for Ulaanbaatar, and ~170 of the 204 khoroos in
 * this app have no curated coordinates. Instead of scattering them randomly
 * inside the (very large, partly mountainous) district polygons, we run a
 * deterministic building-weighted k-means over the REAL OSM building-density
 * grid of each district. Curated khoroo centres stay fixed as anchors.
 *
 * The result is still an APPROXIMATION (labelled as such in the UI) — but it
 * follows the real urban fabric and yields REAL-derived per-khoroo OSM
 * building and ger counts.
 */
import { pointInRing, weightedKMeans, type LngLat, type Ring } from '../utils/geo.ts';

export interface GridSpec {
  dLat: number;
  dLng: number;
  south: number;
  west: number;
}

/** [row, col, gerCount, buildingCount] */
export type GridCell = [number, number, number, number];

export interface KhorooAnchorInput {
  districtId: string;
  ring: Ring;
  khoroosCount: number;
  /** Curated (fixed) khoroo centres by khoroo number. */
  fixed: Array<{ khorooNumber: number; center: LngLat }>;
}

export interface KhorooAnchor {
  districtId: string;
  khorooNumber: number;
  lng: number;
  lat: number;
  osmBuildings: number;
  osmGers: number;
  fixed: boolean;
}

export const cellCenter = (grid: GridSpec, row: number, col: number): LngLat => [
  grid.west + (col + 0.5) * grid.dLng,
  grid.south + (row + 0.5) * grid.dLat,
];

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const d2 = (a: LngLat, b: LngLat) => {
  const kx = Math.cos((47.92 * Math.PI) / 180);
  return ((a[0] - b[0]) * kx) ** 2 + (a[1] - b[1]) ** 2;
};

export function placeKhoroosForDistrict(
  input: KhorooAnchorInput,
  grid: GridSpec,
  cells: GridCell[]
): KhorooAnchor[] {
  const { districtId, ring, khoroosCount, fixed } = input;
  const inside = cells
    .map((c) => ({ p: cellCenter(grid, c[0], c[1]), ger: c[2], all: c[3] }))
    .filter((c) => pointInRing(c.p, ring));
  if (inside.length === 0) return [];

  const snapInside = (p: LngLat): LngLat => {
    if (pointInRing(p, ring)) return p;
    let best = inside[0].p;
    let bestD = Infinity;
    for (const c of inside) {
      const d = d2(p, c.p);
      if (d < bestD) {
        bestD = d;
        best = c.p;
      }
    }
    return best;
  };

  const fixedSorted = [...fixed].sort((a, b) => a.khorooNumber - b.khorooNumber);
  const anchors = fixedSorted.map((f) => snapInside(f.center));
  const centres = weightedKMeans(
    inside.map((c) => ({ p: c.p, w: c.all })),
    khoroosCount,
    anchors,
    hash(`firewatch-${districtId}`)
  ).map(snapInside);

  // Aggregate real OSM counts to the nearest centre (== Voronoi assignment).
  const agg = centres.map(() => ({ all: 0, ger: 0 }));
  for (const c of inside) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < centres.length; i++) {
      const d = d2(c.p, centres[i]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    agg[best].all += c.all;
    agg[best].ger += c.ger;
  }

  // Free centres get the khoroo numbers not used by curated ones, densest first.
  const used = new Set(fixedSorted.map((f) => f.khorooNumber));
  const freeNumbers: number[] = [];
  for (let n = 1; n <= khoroosCount; n++) if (!used.has(n)) freeNumbers.push(n);
  const freeIdx = centres
    .map((_, i) => i)
    .filter((i) => i >= anchors.length)
    .sort((a, b) => agg[b].all - agg[a].all);

  const out: KhorooAnchor[] = [];
  fixedSorted.forEach((f, i) =>
    out.push({
      districtId,
      khorooNumber: f.khorooNumber,
      lng: +centres[i][0].toFixed(5),
      lat: +centres[i][1].toFixed(5),
      osmBuildings: agg[i].all,
      osmGers: agg[i].ger,
      fixed: true,
    })
  );
  freeIdx.forEach((ci, k) => {
    const n = freeNumbers[k];
    if (n === undefined) return;
    out.push({
      districtId,
      khorooNumber: n,
      lng: +centres[ci][0].toFixed(5),
      lat: +centres[ci][1].toFixed(5),
      osmBuildings: agg[ci].all,
      osmGers: agg[ci].ger,
      fixed: false,
    });
  });
  return out.sort((a, b) => a.khorooNumber - b.khorooNumber);
}

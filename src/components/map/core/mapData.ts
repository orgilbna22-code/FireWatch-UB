/**
 * Pure builders that turn app state into GeoJSON for MapLibre sources.
 * No map / DOM access here so everything is unit-testable.
 */
import type { Feature, FeatureCollection, Point, Polygon } from 'geojson';
import type { DistrictData, DistrictWeatherSnapshot, FireStation, IncidentRecord, KhorooData } from '../../../types';
import { OSM_DISTRICT_BOUNDARIES, OSM_HOSPITALS } from '../../../data/geo/index.ts';
import { clippedVoronoi, destination, pointInRing, ringBBox, type LngLat, type Ring } from '../../../utils/geo.ts';
import { riskLevelFromScore } from '../../../utils/riskEngine.ts';
import { UB_DISTRICT_SEEDS } from '../../../data/districtCenters.ts';

export type FC<G extends GeoJSON.Geometry = GeoJSON.Geometry> = FeatureCollection<G>;
export const EMPTY_FC: FC = { type: 'FeatureCollection', features: [] };

const ll = (c: [number, number]): LngLat => [c[1], c[0]];

/* ------------------------------------------------------------------ */
/* Districts                                                           */
/* ------------------------------------------------------------------ */

export function buildDistrictsFC(districts: DistrictData[], isMn: boolean): FC<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const d of districts) {
    const b = OSM_DISTRICT_BOUNDARIES.get(d.id);
    if (!b) continue;
    features.push({
      type: 'Feature',
      id: d.id,
      geometry: b.geometry,
      properties: { id: d.id, name: isMn ? d.nameMn : d.nameEn, score: d.riskScore, level: d.riskLevel },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function buildDistrictLabelsFC(districts: DistrictData[], isMn: boolean): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: districts.map((d) => ({
      type: 'Feature',
      id: d.id,
      geometry: { type: 'Point', coordinates: ll(d.center) },
      properties: { id: d.id, name: isMn ? d.nameMn : d.nameEn, score: d.riskScore },
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Khoroo approximate cells (Voronoi inside the real district border)   */
/* ------------------------------------------------------------------ */

/**
 * Geometry only — depends on khoroo centres, not on scores, so it is
 * computed once and reused while scores change with weather / time slider.
 */
export function computeKhorooCells(khoroos: Pick<KhorooData, 'id' | 'districtId' | 'center'>[]): Map<string, Ring> {
  const out = new Map<string, Ring>();
  const byDistrict = new Map<string, typeof khoroos>();
  for (const k of khoroos) {
    const list = byDistrict.get(k.districtId);
    if (list) list.push(k);
    else byDistrict.set(k.districtId, [k]);
  }
  for (const [districtId, list] of byDistrict) {
    const ring = OSM_DISTRICT_BOUNDARIES.get(districtId)?.geometry.coordinates[0];
    if (!ring) continue;
    const cells = clippedVoronoi(
      list.map((k) => ll(k.center)),
      ring
    );
    list.forEach((k, i) => {
      if (cells[i] && cells[i].length >= 4) out.set(k.id, cells[i]);
    });
  }
  return out;
}

export function buildKhorooCellsFC(
  cells: Map<string, Ring>,
  khoroos: KhorooData[],
  scoreOverride?: Map<string, number>
): FC<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const k of khoroos) {
    const ring = cells.get(k.id);
    if (!ring) continue;
    const score = scoreOverride?.get(k.id) ?? k.riskScore;
    features.push({
      type: 'Feature',
      id: k.id,
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        id: k.id,
        districtId: k.districtId,
        num: k.khorooNumber,
        score,
        level: riskLevelFromScore(score),
        modelled: Boolean(k.isModelled),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function buildKhorooPointsFC(khoroos: KhorooData[], scoreOverride?: Map<string, number>): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: khoroos.map((k) => {
      const score = scoreOverride?.get(k.id) ?? k.riskScore;
      return {
        type: 'Feature',
        id: k.id,
        geometry: { type: 'Point', coordinates: ll(k.center) },
        properties: { id: k.id, num: k.khorooNumber, score, label: `${k.khorooNumber} · ${score}` },
      };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Ger density grid (REAL OSM) + risk surface that follows buildings     */
/* ------------------------------------------------------------------ */

export interface GerGridData {
  grid: { dLat: number; dLng: number; south: number; west: number };
  cells: [number, number, number, number][];
  totals: { gers: number; buildings: number };
  meta: { fetchedAt: string };
}

export function buildGerGridFC(data: GerGridData): FC<Polygon> {
  const { grid } = data;
  const features: Feature<Polygon>[] = [];
  for (const [r, c, ger, all] of data.cells) {
    if (ger < 3) continue;
    const w = grid.west + c * grid.dLng;
    const s = grid.south + r * grid.dLat;
    const e = w + grid.dLng;
    const n = s + grid.dLat;
    features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
      properties: { ger, all, share: Math.round((ger / Math.max(1, all)) * 100) },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * "Where people live" risk squares: each inhabited ~450 m grid cell (REAL OSM
 * buildings) coloured by the MODELLED score of the khoroo it belongs to.
 * Keeps colour off empty mountains that the (large, approximate) khoroo cells
 * would otherwise paint.
 */
export function buildSettlementFC(
  data: GerGridData | null,
  khoroos: KhorooData[],
  cellOwner: Int32Array | null,
  scoreOverride?: Map<string, number>,
  minBuildings = 5
): FC<Point> {
  if (!data || !cellOwner) return { type: 'FeatureCollection', features: [] };
  const { grid } = data;
  const features: Feature<Point>[] = [];
  data.cells.forEach(([r, c, ger, all], i) => {
    const owner = cellOwner[i];
    if (owner < 0 || all < minBuildings) return;
    const k = khoroos[owner];
    const score = scoreOverride?.get(k.id) ?? k.riskScore;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [grid.west + (c + 0.5) * grid.dLng, grid.south + (r + 0.5) * grid.dLat] },
      // d = settlement density 0..1 (log of OSM building count) → dot size
      properties: { kid: k.id, score, ger, all, d: +Math.min(1, Math.log1p(all) / Math.log1p(320)).toFixed(3) },
    });
  });
  return { type: 'FeatureCollection', features };
}

/**
 * Risk heat points: every inhabited grid cell carries the score of the khoroo
 * it belongs to, weighted by how built-up it is. The heat therefore only
 * appears where people actually live (not over mountains), which the old
 * hand-placed hotspot list could not do.
 */
export function buildRiskHeatFC(
  data: GerGridData | null,
  khoroos: KhorooData[],
  cellOwner: Int32Array | null,
  scoreOverride?: Map<string, number>
): FC<Point> {
  if (!data || !cellOwner) {
    return {
      type: 'FeatureCollection',
      features: khoroos.map((k) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: ll(k.center) },
        properties: { w: (scoreOverride?.get(k.id) ?? k.riskScore) / 100 },
      })),
    };
  }
  const { grid } = data;
  const features: Feature<Point>[] = [];
  data.cells.forEach(([r, c, , all], i) => {
    const owner = cellOwner[i];
    if (owner < 0) return;
    const k = khoroos[owner];
    const score = scoreOverride?.get(k.id) ?? k.riskScore;
    const density = Math.min(1, Math.log1p(all) / Math.log1p(400));
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [grid.west + (c + 0.5) * grid.dLng, grid.south + (r + 0.5) * grid.dLat],
      },
      properties: { w: +(((score / 100) ** 1.6) * density).toFixed(3) },
    });
  });
  return { type: 'FeatureCollection', features };
}

/** For each grid cell, the index of the nearest khoroo centre in the same district (or -1). */
// Same grid + khoroo list → same answer; the landing visual and the map both ask for it.
const OWNER_CACHE = new WeakMap<GerGridData, { khoroos: KhorooData[]; owner: Int32Array }>();

export function assignCellsToKhoroos(data: GerGridData, khoroos: KhorooData[]): Int32Array {
  const hit = OWNER_CACHE.get(data);
  if (hit && hit.khoroos === khoroos) return hit.owner;
  const owner = computeOwners(data, khoroos);
  OWNER_CACHE.set(data, { khoroos, owner });
  return owner;
}

function computeOwners(data: GerGridData, khoroos: KhorooData[]): Int32Array {
  const owner = new Int32Array(data.cells.length).fill(-1);
  const kx = Math.cos((47.92 * Math.PI) / 180);
  // bbox pre-check: most (cell, district) pairs are rejected without a polygon test.
  const rings = new Map<string, { ring: Ring; bb: [number, number, number, number] }>();
  for (const [id, f] of OSM_DISTRICT_BOUNDARIES) rings.set(id, { ring: f.geometry.coordinates[0], bb: ringBBox(f.geometry.coordinates[0]) });
  const byDistrict = new Map<string, number[]>();
  khoroos.forEach((k, i) => {
    const l = byDistrict.get(k.districtId);
    if (l) l.push(i);
    else byDistrict.set(k.districtId, [i]);
  });
  const { grid } = data;
  data.cells.forEach(([r, c], idx) => {
    const p: LngLat = [grid.west + (c + 0.5) * grid.dLng, grid.south + (r + 0.5) * grid.dLat];
    for (const [districtId, { ring, bb }] of rings) {
      if (p[0] < bb[0] || p[0] > bb[2] || p[1] < bb[1] || p[1] > bb[3]) continue;
      if (!pointInRing(p, ring)) continue;
      const list = byDistrict.get(districtId) ?? [];
      let best = -1;
      let bestD = Infinity;
      for (const i of list) {
        const k = khoroos[i];
        const d = ((k.center[1] - p[0]) * kx) ** 2 + (k.center[0] - p[1]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      owner[idx] = best;
      break;
    }
  });
  return owner;
}

/* ------------------------------------------------------------------ */
/* Points of interest                                                   */
/* ------------------------------------------------------------------ */

export function buildStationsFC(stations: FireStation[], isMn: boolean): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: stations.map((s) => ({
      type: 'Feature',
      id: s.id,
      geometry: { type: 'Point', coordinates: ll(s.coordinates) },
      properties: {
        id: s.id,
        name: isMn ? s.nameMn : s.nameEn,
        code: s.code,
        verified: s.locationSource === 'osm',
      },
    })),
  };
}

export function circlePolygon(center: LngLat, radiusKm: number, steps = 64): Ring {
  const ring: Ring = [];
  for (let i = 0; i <= steps; i++) ring.push(destination(center, (i / steps) * 360, radiusKm));
  return ring;
}

export function buildCoverageFC(stations: FireStation[]): FC<Polygon> {
  const features: Feature<Polygon>[] = [];
  for (const s of stations) {
    for (const km of [5, 3]) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [circlePolygon(ll(s.coordinates), km)] },
        properties: { km },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

export function buildHospitalsFC(): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: OSM_HOSPITALS.map((h) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [h.lng, h.lat] },
      properties: { name: h.name ?? h.nameEn ?? 'Эмнэлэг', osmId: h.osmId },
    })),
  };
}

export function buildIncidentsFC(incidents: IncidentRecord[], isMn: boolean): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: incidents.map((inc) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: ll(inc.coordinates) },
      properties: {
        date: inc.date,
        severity: inc.severity,
        cause: isMn ? inc.causeGuessMn : inc.causeGuessEn,
      },
    })),
  };
}

/** One wind arrow per district weather point (REAL Open-Meteo). */
export function buildWindFC(
  districts: Record<string, Pick<DistrictWeatherSnapshot, 'windSpeedKmh' | 'windDirectionDeg'>>,
  hourOverride?: Record<string, { windKmh: number; windDirDeg: number } | undefined>
): FC<Point> {
  return {
    type: 'FeatureCollection',
    features: UB_DISTRICT_SEEDS.flatMap((seed) => {
      const h = hourOverride?.[seed.id];
      const w = districts[seed.id];
      if (!h && !w) return [];
      const speed = h ? h.windKmh : w.windSpeedKmh;
      const from = h ? h.windDirDeg : w.windDirectionDeg;
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [seed.lng, seed.lat] },
          // Meteorological direction = where wind comes FROM; arrows point where it goes.
          properties: { speed: Math.round(speed), to: (from + 180) % 360, label: `${Math.round(speed)} км/ц` },
        },
      ];
    }),
  };
}

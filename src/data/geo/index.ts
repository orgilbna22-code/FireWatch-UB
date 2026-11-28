/**
 * Typed access to the REAL OpenStreetMap geodata baked by
 * `scripts/build-geodata.mjs` (© OpenStreetMap contributors, ODbL 1.0).
 *
 * Everything in this module is real, verifiable open data. Nothing here is
 * modelled or invented — derived/modelled layers live elsewhere and carry
 * their own `MODELLED` / `DEMO` badges.
 */
import districtsJson from './ubDistricts.json';
import poisJson from './ubPois.json';
import type { LngLat, Ring } from '../../utils/geo.ts';

export interface GeoMeta {
  fetchedAt: string;
  license: string;
  attribution: string;
  source: string;
}

export interface DistrictBoundaryFeature {
  type: 'Feature';
  id: string;
  properties: { id: string; osmRelation: number; nameMn: string };
  geometry: { type: 'Polygon'; coordinates: LngLat[][] };
}

export interface OsmPoi {
  osmId: string;
  lat: number;
  lng: number;
  name: string | null;
  nameEn: string | null;
}

export interface OsmStation extends OsmPoi {
  unitNumber: number | null;
}

const districts = districtsJson as unknown as {
  meta: GeoMeta;
  type: 'FeatureCollection';
  features: DistrictBoundaryFeature[];
};
const pois = poisJson as unknown as { meta: GeoMeta; stations: OsmStation[]; hospitals: OsmPoi[] };

export const OSM_DISTRICTS_META: GeoMeta = districts.meta;
export const OSM_POIS_META: GeoMeta = pois.meta;

/** Real admin_level=6 boundaries for all 9 districts, keyed by app district id. */
export const OSM_DISTRICT_BOUNDARIES: ReadonlyMap<string, DistrictBoundaryFeature> = new Map(
  districts.features.map((f) => [f.id, f])
);

/** Outer ring of a district in GeoJSON order [lng, lat]. */
export function districtOuterRing(districtId: string): Ring | null {
  return OSM_DISTRICT_BOUNDARIES.get(districtId)?.geometry.coordinates[0] ?? null;
}

/** Outer ring in the app's legacy Leaflet order [lat, lng]. */
export function districtOuterRingLatLng(districtId: string): [number, number][] | null {
  const ring = districtOuterRing(districtId);
  return ring ? ring.map(([lng, lat]) => [lat, lng] as [number, number]) : null;
}

export const OSM_FIRE_STATIONS: readonly OsmStation[] = pois.stations;
export const OSM_HOSPITALS: readonly OsmPoi[] = pois.hospitals;

/** OSM has no `emergency=fire_hydrant` nodes inside UB (verified 2026-11-27). */
export const OSM_HYDRANT_COUNT = 0;

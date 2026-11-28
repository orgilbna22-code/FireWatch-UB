import type { FireStation } from '../../../types';
import { destination, haversineKm, type LngLat } from '../../../utils/geo.ts';

export interface DispatchRoute {
  station: FireStation;
  line: LngLat[];
  distanceKm: number;
  /** Minutes. */
  etaMin: number;
  /** `osrm` = real OSM road network (civilian car profile); `straight` = fallback estimate. */
  method: 'osrm' | 'straight';
}

/** Same modelled assumptions as the khoroo response time (see ubKhorooGenerated). */
export const TURNOUT_MIN = 1.5;
export const URBAN_SPEED_KMH = 28;
export const ROAD_FACTOR = 1.35;

export function nearestStations(target: LngLat, stations: FireStation[], n = 3): FireStation[] {
  return [...stations]
    .sort(
      (a, b) =>
        haversineKm(target, [a.coordinates[1], a.coordinates[0]]) -
        haversineKm(target, [b.coordinates[1], b.coordinates[0]])
    )
    .slice(0, n);
}

export function straightRoute(station: FireStation, target: LngLat): DispatchRoute {
  const from: LngLat = [station.coordinates[1], station.coordinates[0]];
  const km = haversineKm(from, target) * ROAD_FACTOR;
  // Gentle arc so the line reads as "approximate", not as a real road.
  const mid: LngLat = [(from[0] + target[0]) / 2, (from[1] + target[1]) / 2];
  const bulge = destination(mid, 45, Math.min(0.6, km * 0.08));
  return {
    station,
    line: [from, bulge, target],
    distanceKm: Math.round(km * 10) / 10,
    etaMin: Math.round((TURNOUT_MIN + (km / URBAN_SPEED_KMH) * 60) * 10) / 10,
    method: 'straight',
  };
}

const cache = new Map<string, DispatchRoute>();

/**
 * Road route from the public OSRM demo server (OSM road graph, car profile).
 * Falls back to a clearly-labelled straight-line estimate when offline.
 * The OSRM duration is for a civilian car; real fire-apparatus ETA differs.
 */
export async function routeFromStation(station: FireStation, target: LngLat, signal?: AbortSignal): Promise<DispatchRoute> {
  const from: LngLat = [station.coordinates[1], station.coordinates[0]];
  const key = `${station.id}|${target[0].toFixed(4)},${target[1].toFixed(4)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${target[0]},${target[1]}` +
      '?overview=full&geometries=geojson';
    // Always bounded: the caller's abort AND a 7 s timeout (public demo server, no SLA).
    const timeout = AbortSignal.timeout(7000);
    const any = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any;
    const res = await fetch(url, { signal: signal && any ? any([signal, timeout]) : signal ?? timeout });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      code: string;
      routes?: Array<{ distance: number; duration: number; geometry: { coordinates: LngLat[] } }>;
    };
    const r = json.routes?.[0];
    if (json.code !== 'Ok' || !r) throw new Error('No route');
    const route: DispatchRoute = {
      station,
      line: r.geometry.coordinates,
      distanceKm: Math.round(r.distance / 100) / 10,
      etaMin: Math.round((TURNOUT_MIN + r.duration / 60) * 10) / 10,
      method: 'osrm',
    };
    cache.set(key, route);
    return route;
  } catch {
    return straightRoute(station, target);
  }
}

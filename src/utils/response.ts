import { haversineKm, type LngLat } from './geo.ts';

/**
 * Fire-response distance & time ESTIMATES for any point in Ulaanbaatar.
 *
 * Honesty contract
 * - Station / hospital positions: REAL (OpenStreetMap, baked at build time).
 * - Straight-line km: REAL geometry (haversine).
 * - Road km: OSRM on the OSM road graph when the user asks for it (REAL network,
 *   civilian car profile) — otherwise straight × ROAD_FACTOR, labelled ESTIMATED.
 * - Minutes: always ESTIMATED from an assumed urban emergency speed with
 *   published-style adjustments for rush hour and winter roads. This is NOT
 *   dispatch — the UI must say "call 101".
 */

export const ROAD_FACTOR = 1.35;
/** Assumed average emergency-vehicle speed on UB urban roads, free-flow (km/h). */
export const BASE_SPEED_KMH = 28;
/** Minutes from alarm to wheels rolling (range). */
export const TURNOUT_MIN: [number, number] = [1, 2];
/** Speed multipliers. */
export const RUSH_SPEED = 0.7; // 08–10 and 17–20 UB time
export const WINTER_SPEED = 0.85; // Nov–Mar: ice, snow, smog visibility

/** Extra minutes for the last few hundred metres, by khoroo road-access grade (MODELLED). */
export const ACCESS_PENALTY_MIN: Record<string, number> = {
  Сайн: 0,
  Дунд: 0.5,
  Муу: 1.5,
  'Маш муу': 3,
};

export interface ResponseConditions {
  /** Hour 0–23 in Asia/Ulaanbaatar. */
  ubHour: number;
  /** Month 0–11 in Asia/Ulaanbaatar. */
  ubMonth: number;
  rush: boolean;
  winter: boolean;
  /** Effective average speed used for the estimate (km/h). */
  speedKmh: number;
}

export interface StationLike {
  id: string;
  nameMn: string;
  nameEn: string;
  /** [lat, lng] */
  coordinates: [number, number];
}

export interface ResponseOption<S extends StationLike = StationLike> {
  station: S;
  straightKm: number;
  roadKm: number;
  roadMethod: 'estimated' | 'osrm';
  /** [low, high] minutes, integers. */
  etaMin: [number, number];
}

export interface PlaceLike {
  name: string | null;
  nameEn?: string | null;
  lat: number;
  lng: number;
}

export interface ResponseEstimate<S extends StationLike = StationLike> {
  options: ResponseOption<S>[];
  hospital: { place: PlaceLike; straightKm: number } | null;
  conditions: ResponseConditions;
  accessPenaltyMin: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function ubParts(date: Date): { hour: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ulaanbaatar',
    hour: 'numeric',
    hourCycle: 'h23',
    month: 'numeric',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? date.getHours()) % 24;
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1) - 1;
  return { hour, month };
}

export function isRushHour(ubHour: number): boolean {
  return (ubHour >= 8 && ubHour < 10) || (ubHour >= 17 && ubHour < 20);
}

export function isWinterRoads(ubMonth: number): boolean {
  return ubMonth >= 10 || ubMonth <= 2; // Nov..Mar
}

export function responseConditions(date: Date = new Date()): ResponseConditions {
  const { hour, month } = ubParts(date);
  const rush = isRushHour(hour);
  const winter = isWinterRoads(month);
  const speedKmh = round1(BASE_SPEED_KMH * (rush ? RUSH_SPEED : 1) * (winter ? WINTER_SPEED : 1));
  return { ubHour: hour, ubMonth: month, rush, winter, speedKmh };
}

/**
 * ETA range for a road distance. The band is ±20–25 % around the expected
 * drive time (traffic lights, junctions, parked cars), plus turnout and the
 * modelled last-metres access penalty.
 */
export function etaRange(roadKm: number, cond: ResponseConditions, accessPenaltyMin = 0): [number, number] {
  const drive = (Math.max(0, roadKm) / cond.speedKmh) * 60;
  const lo = TURNOUT_MIN[0] + drive * 0.8 + accessPenaltyMin * 0.5;
  const hi = TURNOUT_MIN[1] + drive * 1.25 + accessPenaltyMin;
  const l = Math.max(1, Math.floor(lo));
  return [l, Math.max(l + 1, Math.ceil(hi))];
}

export function optionFor<S extends StationLike>(
  station: S,
  point: LngLat,
  cond: ResponseConditions,
  accessPenaltyMin = 0,
  roadKmOverride?: number
): ResponseOption<S> {
  const straight = haversineKm([station.coordinates[1], station.coordinates[0]], point);
  const road = roadKmOverride ?? straight * ROAD_FACTOR;
  return {
    station,
    straightKm: round1(straight),
    roadKm: round1(road),
    roadMethod: roadKmOverride != null ? 'osrm' : 'estimated',
    etaMin: etaRange(road, cond, accessPenaltyMin),
  };
}

export function estimateResponse<S extends StationLike>(
  point: LngLat,
  stations: readonly S[],
  hospitals: readonly PlaceLike[],
  opts: { date?: Date; access?: string | null; n?: number } = {}
): ResponseEstimate<S> {
  const cond = responseConditions(opts.date);
  const penalty = opts.access ? ACCESS_PENALTY_MIN[opts.access] ?? 0 : 0;
  const options = stations
    .map((s) => optionFor(s, point, cond, penalty))
    .sort((a, b) => a.straightKm - b.straightKm)
    .slice(0, opts.n ?? 3);
  let hospital: ResponseEstimate['hospital'] = null;
  // Prefer named facilities (an unnamed OSM node is hard to act on); fall back to any.
  const named = hospitals.filter((h) => h.name);
  for (const h of named.length ? named : hospitals) {
    const km = haversineKm([h.lng, h.lat], point);
    if (!hospital || km < hospital.straightKm) hospital = { place: h, straightKm: km };
  }
  if (hospital) hospital = { ...hospital, straightKm: round1(hospital.straightKm) };
  return { options, hospital, conditions: cond, accessPenaltyMin: penalty };
}

/** Point along a polyline at fraction t (0–1) by length — for placing the km label. */
export function pointAlong(line: LngLat[], t = 0.5): LngLat {
  if (line.length === 0) return [0, 0];
  if (line.length === 1) return line[0];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    const d = haversineKm(line[i - 1], line[i]);
    seg.push(d);
    total += d;
  }
  let want = total * Math.min(1, Math.max(0, t));
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const f = seg[i] === 0 ? 0 : Math.min(1, want / seg[i]);
      const a = line[i];
      const b = line[i + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    want -= seg[i];
  }
  return line[line.length - 1];
}

import type { Feature, FeatureCollection, Polygon } from 'geojson';
import { destination, type LngLat } from '../../../utils/geo.ts';

/**
 * Smoke plume footprint: a widening cone downwind of the fire.
 * Length grows with wind speed and elapsed minutes; spread half-angle
 * narrows in strong wind (plumes "lie down"). Returns nested shells
 * (inner = dense) so the layer can fade outwards. SIMULATION — not a
 * dispersion model.
 */
export function plumeShells(
  origin: LngLat,
  windFromDeg: number,
  windSpeedKmh: number,
  minutes: number
): FeatureCollection<Polygon> {
  const to = (windFromDeg + 180) % 360;
  const v = Math.max(3, windSpeedKmh);
  const lengthKm = Math.min(6, 0.15 + (v / 60) * (minutes / 60) * 6 + minutes * 0.01);
  const halfAngle = Math.max(9, 32 - v * 0.6);
  const features: Feature<Polygon>[] = [];
  const shells = [
    { f: 1, a: 1, density: 0.18 },
    { f: 0.72, a: 0.7, density: 0.28 },
    { f: 0.42, a: 0.45, density: 0.4 },
  ];
  for (const s of shells) {
    const len = lengthKm * s.f;
    const ha = halfAngle * s.a;
    // Base on the right side, sweep the arc right→left, close on the left (non self-intersecting).
    const ring: LngLat[] = [destination(origin, to + 90, 0.04), destination(origin, to - 90, 0.04)];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const ang = to + ha - (2 * ha * i) / steps;
      ring.splice(1 + i, 0, destination(origin, ang, len));
    }
    ring.push(ring[0]);
    features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { density: s.density } });
  }
  return { type: 'FeatureCollection', features };
}

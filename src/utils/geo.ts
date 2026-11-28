/**
 * Small, dependency-free computational-geometry helpers used by the map.
 *
 * Coordinates follow GeoJSON order: [lng, lat]. Distances that matter for
 * shape (Voronoi bisectors, k-means) are computed in a local equirectangular
 * projection so that a degree of longitude is not treated as a degree of
 * latitude (at UB's 48°N they differ by ~33 %).
 */

export type LngLat = [number, number];
export type Ring = LngLat[];

const DEG = Math.PI / 180;
export const UB_REF_LAT = 47.92;
const KX = Math.cos(UB_REF_LAT * DEG);

/** Project lng/lat → local planar units (degrees of latitude). */
export const toPlane = ([lng, lat]: LngLat): LngLat => [lng * KX, lat];
export const fromPlane = ([x, y]: LngLat): LngLat => [x / KX, y];

export function haversineKm(a: LngLat, b: LngLat): number {
  const R = 6371;
  const dLat = (b[1] - a[1]) * DEG;
  const dLng = (b[0] - a[0]) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * DEG) * Math.cos(b[1] * DEG) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Initial bearing in degrees (0 = north, clockwise) from a to b. */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const φ1 = a[1] * DEG;
  const φ2 = b[1] * DEG;
  const Δλ = (b[0] - a[0]) * DEG;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

/** Move a point `distKm` along `bearing` (degrees). Spherical, good to <0.1 % at city scale. */
export function destination(p: LngLat, bearing: number, distKm: number): LngLat {
  const R = 6371;
  const δ = distKm / R;
  const θ = bearing * DEG;
  const φ1 = p[1] * DEG;
  const λ1 = p[0] * DEG;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [λ2 / DEG, φ2 / DEG];
}

/** Ray-casting point-in-ring test (ring may be open or closed). */
export function pointInRing(p: LngLat, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Shoelace area in planar units² (positive = counter-clockwise). */
export function signedArea(ring: Ring): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a / 2;
}

/** Area of a lng/lat ring in km² (local projection). */
export function ringAreaKm2(ring: Ring): number {
  const planar = Math.abs(signedArea(ring.map(toPlane)));
  return planar * 111.32 * 111.32;
}

export function ringCentroid(ring: Ring): LngLat {
  const pts = ring.map(toPlane);
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f;
    cx += (pts[j][0] + pts[i][0]) * f;
    cy += (pts[j][1] + pts[i][1]) * f;
  }
  if (Math.abs(a) < 1e-14) {
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return fromPlane([mx, my]);
  }
  return fromPlane([cx / (3 * a), cy / (3 * a)]);
}

export function ringBBox(ring: Ring): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

/**
 * Clip `subject` (any simple polygon) by the half-plane { q : (q - m)·n <= 0 }.
 * Works in planar coordinates. Sutherland–Hodgman single-edge step.
 */
function clipHalfPlane(subject: Ring, m: LngLat, n: LngLat): Ring {
  const out: Ring = [];
  const side = (q: LngLat) => (q[0] - m[0]) * n[0] + (q[1] - m[1]) * n[1];
  for (let i = 0; i < subject.length; i++) {
    const cur = subject[i];
    const prev = subject[(i + subject.length - 1) % subject.length];
    const sc = side(cur);
    const sp = side(prev);
    if (sc <= 0) {
      if (sp > 0) out.push(intersect(prev, cur, sp, sc));
      out.push(cur);
    } else if (sp <= 0) {
      out.push(intersect(prev, cur, sp, sc));
    }
  }
  return out;
}

function intersect(a: LngLat, b: LngLat, sa: number, sb: number): LngLat {
  const t = sa / (sa - sb);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

const openRing = (ring: Ring): Ring =>
  ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring.slice(0, -1)
    : ring.slice();

const closeRing = (ring: Ring): Ring => (ring.length > 0 ? [...ring, ring[0]] : ring);

/**
 * Voronoi cells of `sites` clipped to `boundary` (lng/lat, possibly concave).
 *
 * Each cell is obtained by clipping the boundary polygon with the half-planes
 * that are closer to its site than to every other site. Clipping a concave
 * polygon by half-planes is exact (Sutherland–Hodgman is valid for convex
 * *clip windows*, and a half-plane is convex). Complexity O(n² · v) which is
 * trivial for ≤ 50 khoroos per district.
 */
export function clippedVoronoi(sites: LngLat[], boundary: Ring): Ring[] {
  const poly = openRing(boundary).map(toPlane);
  const ps = sites.map(toPlane);
  return ps.map((p, i) => {
    let cell = poly;
    for (let j = 0; j < ps.length && cell.length > 0; j++) {
      if (j === i) continue;
      const q = ps[j];
      if (q[0] === p[0] && q[1] === p[1]) continue;
      const m: LngLat = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const n: LngLat = [q[0] - p[0], q[1] - p[1]];
      cell = clipHalfPlane(cell, m, n);
    }
    return cell.length >= 3 ? closeRing(cell.map(fromPlane)) : [];
  });
}

/** Douglas–Peucker simplification (planar tolerance in degrees of latitude). */
export function simplifyRing(ring: Ring, tolerance: number): Ring {
  if (ring.length <= 4) return ring;
  const pts = ring.map(toPlane);
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  // Closed rings start and end on the same vertex, which makes the first
  // chord degenerate. Split at the vertex farthest from the start instead.
  let far = Math.floor(pts.length / 2);
  let farD = -1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  keep[far] = 1;
  const stack: Array<[number, number]> = [
    [0, far],
    [far, pts.length - 1],
  ];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    const [x1, y1] = pts[s];
    const [x2, y2] = pts[e];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1e-12;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out = ring.filter((_, i) => keep[i] === 1);
  return out.length >= 4 ? out : ring;
}

export interface WeightedPoint {
  p: LngLat;
  w: number;
}

/**
 * Deterministic weighted k-means with optional fixed anchors.
 * `anchors` keep their position (curated khoroo centres); the remaining
 * `k - anchors.length` centres are seeded with weighted k-means++ using a
 * seeded PRNG so the output is reproducible across builds.
 */
export function weightedKMeans(
  points: WeightedPoint[],
  k: number,
  anchors: LngLat[] = [],
  seed = 1,
  iterations = 30
): LngLat[] {
  if (points.length === 0 || k <= 0) return anchors.slice(0, k);
  let s = seed >>> 0 || 1;
  const rand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
  const P = points.map((pt) => toPlane(pt.p));
  const W = points.map((pt) => Math.max(0, pt.w));
  const fixed = anchors.slice(0, k).map(toPlane);
  const centres: LngLat[] = [...fixed];
  const d2 = (a: LngLat, b: LngLat) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

  if (centres.length === 0) {
    // weighted pick of the first centre
    const total = W.reduce((a, b) => a + b, 0) || 1;
    let r = rand() * total;
    let idx = 0;
    for (; idx < P.length - 1 && r > W[idx]; idx++) r -= W[idx];
    centres.push(P[idx]);
  }
  while (centres.length < Math.min(k, P.length + fixed.length)) {
    const dist = P.map((p, i) => W[i] * Math.min(...centres.map((c) => d2(p, c))));
    const total = dist.reduce((a, b) => a + b, 0);
    if (total <= 0) break;
    let r = rand() * total;
    let idx = 0;
    for (; idx < dist.length - 1 && r > dist[idx]; idx++) r -= dist[idx];
    centres.push(P[idx]);
  }

  for (let it = 0; it < iterations; it++) {
    const sx = new Array(centres.length).fill(0);
    const sy = new Array(centres.length).fill(0);
    const sw = new Array(centres.length).fill(0);
    for (let i = 0; i < P.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centres.length; c++) {
        const d = d2(P[i], centres[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sx[best] += P[i][0] * W[i];
      sy[best] += P[i][1] * W[i];
      sw[best] += W[i];
    }
    let moved = 0;
    for (let c = fixed.length; c < centres.length; c++) {
      if (sw[c] <= 0) continue;
      const nc: LngLat = [sx[c] / sw[c], sy[c] / sw[c]];
      moved += d2(nc, centres[c]);
      centres[c] = nc;
    }
    if (moved < 1e-12) break;
  }
  return centres.map(fromPlane);
}

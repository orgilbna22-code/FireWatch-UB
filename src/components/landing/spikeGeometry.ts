/**
 * Pure geometry for the landing hero "spike map" (no DOM): projects the REAL OSM
 * settlement grid of Ulaanbaatar onto a tilted ground plane and turns every
 * ~450 m cell into one vertical spike.
 *
 *   spike height = real OSM buildings in the cell (linear, so heights compare honestly)
 *   spike colour = today's MODELLED risk level of the khoroo that owns the cell
 *
 * Kept separate from the React component so the projection, fitting, draw order
 * and hit-testing are unit-tested.
 */

/** Urban core of Ulaanbaatar shown in the hero (lng/lat). Wide enough to keep the northern ger areas. */
export const HERO_VIEW = { west: 106.66, east: 107.2, south: 47.82, north: 48.02 } as const;
/** Sükhbaatar Square — the intro wave starts here. */
export const CITY_CENTRE = { lng: 106.9176, lat: 47.9186 } as const;

export const PROJ = {
  /** Ground rotation in degrees (negative = clockwise), matching the map's typical north-up-ish feel. */
  rotateDeg: -20,
  /** Vertical squash of the ground plane: 1 = top-down, 0 = edge-on. */
  tilt: 0.72,
  /** Height of the tallest spike, in ground kilometres. */
  maxHeightKm: 10,
  /** Cells with fewer buildings are noise (single sheds, mis-tags). */
  minBuildings: 4,
} as const;

const LAT0 = 47.92;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110.57;
const ROT = (PROJ.rotateDeg * Math.PI) / 180;
const COS = Math.cos(ROT);
const SIN = Math.sin(ROT);

/** lng/lat → projected ground point (km-like units, screen orientation: y grows downwards). */
export function projectGround(lng: number, lat: number): [number, number] {
  const x = (lng - CITY_CENTRE.lng) * KX;
  const y = (lat - CITY_CENTRE.lat) * KY;
  const rx = x * COS - y * SIN;
  const ry = x * SIN + y * COS;
  return [rx, -ry * PROJ.tilt];
}

export interface SpikeInput {
  lng: number;
  lat: number;
  buildings: number;
  /** Index into the caller's district list. */
  group: number;
  /** 0 low · 1 moderate · 2 high · 3 very high */
  level: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface SpikeScene {
  n: number;
  /** Ground point, projected units. Sorted far → near (ascending y) so later spikes paint over earlier ones. */
  x: Float32Array;
  y: Float32Array;
  /** Spike height, projected units. */
  h: Float32Array;
  group: Int16Array;
  level: Uint8Array;
  /** Intro start offset 0..1 by distance from the centre. */
  delay: Float32Array;
  /** Bounds of ground points and spike tips together. */
  bounds: Bounds;
  maxBuildings: number;
}

export function inHeroView(lng: number, lat: number): boolean {
  return lng >= HERO_VIEW.west && lng <= HERO_VIEW.east && lat >= HERO_VIEW.south && lat <= HERO_VIEW.north;
}

export function buildScene(inputs: SpikeInput[]): SpikeScene {
  const pts = inputs.map((c) => {
    const [x, y] = projectGround(c.lng, c.lat);
    return { x, y, c };
  });
  pts.sort((a, b) => a.y - b.y || a.x - b.x);
  const n = pts.length;
  const maxBuildings = pts.reduce((m, p) => Math.max(m, p.c.buildings), 1);
  const scene: SpikeScene = {
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    h: new Float32Array(n),
    group: new Int16Array(n),
    level: new Uint8Array(n),
    delay: new Float32Array(n),
    bounds: { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
    maxBuildings,
  };
  let maxDist = 1e-6;
  const dist = new Float32Array(n);
  pts.forEach((p, i) => {
    const h = (PROJ.maxHeightKm * p.c.buildings) / maxBuildings;
    scene.x[i] = p.x;
    scene.y[i] = p.y;
    scene.h[i] = h;
    scene.group[i] = p.c.group;
    scene.level[i] = p.c.level;
    const b = scene.bounds;
    b.minX = Math.min(b.minX, p.x);
    b.maxX = Math.max(b.maxX, p.x);
    b.minY = Math.min(b.minY, p.y - h);
    b.maxY = Math.max(b.maxY, p.y);
    // Distance on the un-squashed ground so the wave is a circle, not an ellipse.
    dist[i] = Math.hypot(p.x, p.y / PROJ.tilt);
    maxDist = Math.max(maxDist, dist[i]);
  });
  for (let i = 0; i < n; i++) scene.delay[i] = dist[i] / maxDist;
  return scene;
}

export interface Fit {
  scale: number;
  ox: number;
  oy: number;
}

/** Uniform scale + offset that fits the bounds into a W×H box (CSS px) with padding. */
export function fitBounds(b: Bounds, W: number, H: number, pad: { x: number; top: number; bottom: number }): Fit {
  const bw = Math.max(1e-6, b.maxX - b.minX);
  const bh = Math.max(1e-6, b.maxY - b.minY);
  const scale = Math.max(0.01, Math.min((W - 2 * pad.x) / bw, (H - pad.top - pad.bottom) / bh));
  const ox = (W - bw * scale) / 2 - b.minX * scale;
  const oy = pad.top + (H - pad.top - pad.bottom - bh * scale) / 2 - b.minY * scale;
  return { scale, ox, oy };
}

/**
 * Index of the spike under a pointer (CSS px), or -1. Distance is measured to the
 * whole vertical spike (ground point → tip); among near-equal hits the nearer
 * (later-drawn) spike wins, because that is the one on top.
 */
export function hitTest(scene: SpikeScene, fit: Fit, px: number, py: number, maxDist = 9): number {
  let best = -1;
  let bestD = maxDist;
  for (let i = 0; i < scene.n; i++) {
    const gx = fit.ox + scene.x[i] * fit.scale;
    const dx = Math.abs(px - gx);
    if (dx > maxDist) continue;
    const gy = fit.oy + scene.y[i] * fit.scale;
    const ty = gy - scene.h[i] * fit.scale;
    const dy = py < ty ? ty - py : py > gy ? py - gy : 0;
    const d = Math.hypot(dx, dy);
    if (d <= bestD + 0.75) {
      best = i;
      bestD = Math.min(bestD, d);
    }
  }
  return best;
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** Rise progress (0..1) of one spike at global intro time t (0..1). */
export function riseAt(t: number, delay: number): number {
  const START_SPREAD = 0.55;
  const RISE = 1 - START_SPREAD;
  return easeOutCubic((t - delay * START_SPREAD) / RISE);
}

/** Mix two #rrggbb colours; f = 0 → a, 1 → b. */
export function mixHex(a: string, b: string, f: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 255;
  const m = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * f);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}

/** Ray-casting point-in-polygon on a projected ring. */
export function pointInRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * District under a pointer (CSS px), by the real district outline on the ground plane — or -1.
 * Ground regions are large and never overlap, so the answer is stable while the pointer moves;
 * thin spikes overlap each other and made "the spike nearest the pointer" jump between districts.
 */
export function groupAtGround(
  outlines: { group: number; ring: [number, number][] }[],
  fit: Fit,
  px: number,
  py: number,
  allowed?: (group: number) => boolean
): number {
  const x = (px - fit.ox) / fit.scale;
  const y = (py - fit.oy) / fit.scale;
  for (const o of outlines) {
    if (allowed && !allowed(o.group)) continue;
    if (pointInRing(x, y, o.ring)) return o.group;
  }
  return -1;
}

/**
 * Building-to-building fire spread SIMULATION (educational, not a forecast).
 *
 * Model (deliberately simple and fully documented in the HUD):
 *  - One tick = 1 simulated minute.
 *  - A burning building can ignite a neighbour within reach. Probability per
 *    tick decays with distance and is boosted downwind / reduced upwind:
 *        p = base · e^(−d/L) · (1 + k_w · max(0, cos Δθ) · v/20) · (1 − 0.5·max(0, −cos Δθ)) · fuel
 *    where Δθ is the angle between the wind direction and the bearing to the neighbour.
 *  - Fuel factor: small footprints (< 70 m², typical ger / wooden house) 1.35;
 *    mid-size 0.9; tall (≥ 12 m, mostly concrete apartments) 0.35.
 *  - A building burns for `burnTicks` then is "burnt out" and stops spreading.
 *  - Seeded PRNG → identical runs for identical inputs (reproducible demos).
 */

export interface SimBuilding {
  id: number;
  lng: number;
  lat: number;
  areaM2: number;
  heightM: number;
}

export interface SpreadParams {
  windSpeedKmh: number;
  /** meteorological: direction wind blows FROM */
  windFromDeg: number;
  baseProb?: number;
  decayM?: number;
  windK?: number;
  maxReachM?: number;
  burnTicks?: number;
  seed?: number;
}

export const enum BurnState {
  Unburnt = 0,
  Burning = 1,
  BurntOut = 2,
}

export interface SpreadSnapshot {
  tick: number;
  burning: number;
  burnt: number;
  /** max distance from ignition to any affected building (m) */
  frontM: number;
  changed: number[];
}

const M_PER_DEG_LAT = 111_320;

export function fuelFactor(b: Pick<SimBuilding, 'areaM2' | 'heightM'>): number {
  if (b.heightM >= 12) return 0.35;
  if (b.areaM2 < 70) return 1.35;
  return 0.9;
}

export class FireSpreadSim {
  readonly state: Uint8Array;
  private burnAge: Uint16Array;
  private neighbours: Array<Array<{ j: number; d: number; brg: number }>>;
  private rand: () => number;
  private tickNo = 0;
  private ignition: [number, number];
  private p: Required<SpreadParams>;
  private xy: Array<[number, number]>;

  constructor(readonly buildings: SimBuilding[], ignitionLngLat: [number, number], params: SpreadParams) {
    this.p = {
      baseProb: 0.07,
      decayM: 11,
      windK: 1.6,
      maxReachM: 45,
      burnTicks: 20,
      seed: 20261127,
      ...params,
    };
    this.ignition = ignitionLngLat;
    const n = buildings.length;
    this.state = new Uint8Array(n);
    this.burnAge = new Uint16Array(n);
    let s = this.p.seed >>> 0 || 1;
    this.rand = () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };

    // Local metric coordinates around the ignition point.
    const cos = Math.cos((ignitionLngLat[1] * Math.PI) / 180);
    this.xy = buildings.map((b) => [
      (b.lng - ignitionLngLat[0]) * M_PER_DEG_LAT * cos,
      (b.lat - ignitionLngLat[1]) * M_PER_DEG_LAT,
    ]);

    // Spatial hash for neighbour search.
    const cell = this.p.maxReachM + this.p.maxReachM * 0.6; // downwind reach extension
    const grid = new Map<string, number[]>();
    const key = (x: number, y: number) => `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    this.xy.forEach(([x, y], i) => {
      const k = key(x, y);
      const l = grid.get(k);
      if (l) l.push(i);
      else grid.set(k, [i]);
    });
    this.neighbours = this.xy.map(([x, y], i) => {
      const out: Array<{ j: number; d: number; brg: number }> = [];
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
            if (j === i) continue;
            const ex = this.xy[j][0] - x;
            const ey = this.xy[j][1] - y;
            // Use edge-to-edge-ish distance: subtract half the footprint "radius" of both.
            const rI = Math.sqrt(buildings[i].areaM2 / Math.PI);
            const rJ = Math.sqrt(buildings[j].areaM2 / Math.PI);
            const d = Math.max(0, Math.hypot(ex, ey) - rI - rJ);
            if (d > cell) continue;
            out.push({ j, d, brg: (Math.atan2(ex, ey) * 180) / Math.PI });
          }
        }
      }
      return out;
    });

    // Ignite the building closest to the ignition point.
    let best = -1;
    let bestD = Infinity;
    this.xy.forEach(([x, y], i) => {
      const d = Math.hypot(x, y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) this.state[best] = BurnState.Burning;
  }

  get tick() {
    return this.tickNo;
  }

  /** Advance one simulated minute. Returns indices whose state changed. */
  step(): SpreadSnapshot {
    const { windSpeedKmh, windFromDeg, baseProb, decayM, windK, maxReachM, burnTicks } = this.p;
    const windTo = (windFromDeg + 180) % 360;
    const changed: number[] = [];
    const toIgnite: number[] = [];
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i] !== BurnState.Burning) continue;
      for (const { j, d, brg } of this.neighbours[i]) {
        if (this.state[j] !== BurnState.Unburnt) continue;
        const align = Math.cos(((brg - windTo) * Math.PI) / 180);
        const reach = maxReachM * (1 + Math.max(0, align) * Math.min(1, windSpeedKmh / 40) * 0.6);
        if (d > reach) continue;
        const windBoost = 1 + windK * Math.max(0, align) * (windSpeedKmh / 20);
        const upwindDamp = 1 - 0.5 * Math.max(0, -align);
        const p = baseProb * Math.exp(-d / decayM) * windBoost * upwindDamp * fuelFactor(this.buildings[j]);
        if (this.rand() < Math.min(0.95, p)) toIgnite.push(j);
      }
      this.burnAge[i] += 1;
      if (this.burnAge[i] >= burnTicks) {
        this.state[i] = BurnState.BurntOut;
        changed.push(i);
      }
    }
    for (const j of toIgnite) {
      if (this.state[j] === BurnState.Unburnt) {
        this.state[j] = BurnState.Burning;
        changed.push(j);
      }
    }
    this.tickNo += 1;
    return this.snapshot(changed);
  }

  snapshot(changed: number[] = []): SpreadSnapshot {
    let burning = 0;
    let burnt = 0;
    let front = 0;
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i] === BurnState.Unburnt) continue;
      if (this.state[i] === BurnState.Burning) burning += 1;
      else burnt += 1;
      front = Math.max(front, Math.hypot(this.xy[i][0], this.xy[i][1]));
    }
    return { tick: this.tickNo, burning, burnt, frontM: Math.round(front), changed };
  }

  /** Centroid of currently burning buildings (for the smoke plume origin). */
  fireCentroid(): [number, number] {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i] !== BurnState.Burning) continue;
      sx += this.buildings[i].lng;
      sy += this.buildings[i].lat;
      n += 1;
    }
    return n > 0 ? [sx / n, sy / n] : this.ignition;
  }
}

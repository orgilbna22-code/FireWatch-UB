import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScene,
  CITY_CENTRE,
  fitBounds,
  hitTest,
  inHeroView,
  mixHex,
  PROJ,
  projectGround,
  riseAt,
  type SpikeInput,
} from './spikeGeometry.ts';

const cell = (lng: number, lat: number, buildings: number, group = 0, level = 0): SpikeInput => ({ lng, lat, buildings, group, level });

test('projectGround puts Sükhbaatar Square at the origin and north further up the screen', () => {
  const [x, y] = projectGround(CITY_CENTRE.lng, CITY_CENTRE.lat);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9);
  const [, yNorth] = projectGround(CITY_CENTRE.lng, CITY_CENTRE.lat + 0.05);
  assert.ok(yNorth < 0, 'north is drawn higher (smaller screen y)');
});

test('buildScene draws far cells first and keeps spike height linear in building count', () => {
  const s = buildScene([cell(106.92, 47.88, 100), cell(106.92, 47.96, 50), cell(106.92, 47.92, 200)]);
  assert.equal(s.n, 3);
  for (let i = 1; i < s.n; i++) assert.ok(s.y[i - 1] <= s.y[i], 'ascending ground y = far → near');
  assert.equal(s.maxBuildings, 200);
  const byBuildings = new Map<number, number>();
  for (let i = 0; i < s.n; i++) byBuildings.set(Math.round((s.h[i] / PROJ.maxHeightKm) * 200), s.h[i]);
  assert.ok(Math.abs(byBuildings.get(100)! * 2 - byBuildings.get(200)!) < 1e-6, '2× buildings → 2× height');
  assert.ok(Math.abs(byBuildings.get(200)! - PROJ.maxHeightKm) < 1e-6);
});

test('intro delays grow with distance from the centre and every spike is fully up at t = 1', () => {
  const s = buildScene([cell(CITY_CENTRE.lng, CITY_CENTRE.lat, 10), cell(107.1, 47.92, 10)]);
  const centre = s.delay[0] < s.delay[1] ? 0 : 1;
  assert.equal(s.delay[centre], 0);
  assert.equal(Math.max(s.delay[0], s.delay[1]), 1);
  assert.equal(riseAt(1, 1), 1);
  assert.equal(riseAt(0, 0.5), 0);
  assert.ok(riseAt(0.5, 0) > riseAt(0.5, 1));
});

test('fitBounds keeps every ground point and tip inside the padded box', () => {
  const s = buildScene([cell(106.7, 47.85, 300), cell(107.15, 48.0, 40), cell(106.9, 47.92, 800)]);
  const W = 640;
  const H = 372;
  const pad = { x: 8, top: 10, bottom: 14 };
  const f = fitBounds(s.bounds, W, H, pad);
  for (let i = 0; i < s.n; i++) {
    const gx = f.ox + s.x[i] * f.scale;
    const gy = f.oy + s.y[i] * f.scale;
    const ty = gy - s.h[i] * f.scale;
    assert.ok(gx >= pad.x - 0.01 && gx <= W - pad.x + 0.01, `x in box (${gx})`);
    assert.ok(ty >= pad.top - 0.01 && gy <= H - pad.bottom + 0.01, `y in box (${ty}..${gy})`);
  }
});

test('hitTest finds the spike under the pointer, prefers the nearer one, and misses empty sky', () => {
  // Two spikes on the same screen column: the southern one is nearer (drawn later).
  const s = buildScene([cell(106.92, 47.95, 400, 1), cell(106.92, 47.9, 400, 2)]);
  const f = fitBounds(s.bounds, 400, 300, { x: 10, top: 10, bottom: 10 });
  const near = s.n - 1;
  const gx = f.ox + s.x[near] * f.scale;
  const gy = f.oy + s.y[near] * f.scale;
  const mid = gy - (s.h[near] * f.scale) / 2;
  assert.equal(hitTest(s, f, gx, mid), near);
  assert.equal(s.group[hitTest(s, f, gx, gy)], 2);
  assert.equal(hitTest(s, f, 2, 2), -1);
});

test('inHeroView and mixHex behave at their edges', () => {
  assert.ok(inHeroView(106.92, 47.92));
  assert.ok(!inHeroView(107.3, 47.92));
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#102030', '#102030', 0.5), '#102030');
});

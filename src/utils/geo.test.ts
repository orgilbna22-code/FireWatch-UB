import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bearingDeg,
  clippedVoronoi,
  destination,
  haversineKm,
  pointInRing,
  ringAreaKm2,
  ringCentroid,
  simplifyRing,
  weightedKMeans,
  type LngLat,
  type Ring,
} from './geo';

const square: Ring = [
  [106.8, 47.9],
  [106.9, 47.9],
  [106.9, 48.0],
  [106.8, 48.0],
  [106.8, 47.9],
];

test('haversineKm and destination round-trip at UB latitude', () => {
  const a: LngLat = [106.9177, 47.9184];
  const b = destination(a, 90, 5);
  assert.ok(Math.abs(haversineKm(a, b) - 5) < 0.01);
  assert.ok(Math.abs(bearingDeg(a, b) - 90) < 0.2);
});

test('pointInRing detects interior and exterior points', () => {
  assert.equal(pointInRing([106.85, 47.95], square), true);
  assert.equal(pointInRing([106.95, 47.95], square), false);
});

test('ringAreaKm2 and ringCentroid behave for a simple square', () => {
  const area = ringAreaKm2(square);
  // 0.1° lat ≈ 11.13 km, 0.1° lng at 47.95° ≈ 7.45 km → ≈ 83 km²
  assert.ok(area > 78 && area < 88, `area=${area}`);
  const c = ringCentroid(square);
  assert.ok(Math.abs(c[0] - 106.85) < 1e-6 && Math.abs(c[1] - 47.95) < 1e-6);
});

test('clippedVoronoi partitions the boundary: cells contain their site and areas sum to the boundary', () => {
  const sites: LngLat[] = [
    [106.82, 47.92],
    [106.88, 47.93],
    [106.85, 47.98],
  ];
  const cells = clippedVoronoi(sites, square);
  assert.equal(cells.length, 3);
  cells.forEach((cell, i) => {
    assert.ok(cell.length >= 4, 'closed ring with ≥3 vertices');
    assert.ok(pointInRing(sites[i], cell), `site ${i} inside its own cell`);
  });
  const total = cells.reduce((s, c) => s + ringAreaKm2(c), 0);
  assert.ok(Math.abs(total - ringAreaKm2(square)) < 0.01, `sum=${total}`);
});

test('clippedVoronoi handles a concave (L-shaped) boundary', () => {
  const L: Ring = [
    [0, 0],
    [2, 0],
    [2, 1],
    [1, 1],
    [1, 2],
    [0, 2],
    [0, 0],
  ];
  const cells = clippedVoronoi(
    [
      [0.5, 0.5],
      [1.5, 0.5],
      [0.5, 1.5],
    ],
    L
  );
  const total = cells.reduce((s, c) => s + ringAreaKm2(c), 0);
  assert.ok(Math.abs(total - ringAreaKm2(L)) < 1e-6);
});

test('simplifyRing keeps the shape but drops collinear points', () => {
  const dense: Ring = [];
  for (let i = 0; i <= 10; i++) dense.push([106.8 + i * 0.01, 47.9]);
  dense.push([106.9, 48.0], [106.8, 48.0], [106.8, 47.9]);
  const simple = simplifyRing(dense, 0.0001);
  assert.ok(simple.length < dense.length);
  assert.ok(Math.abs(ringAreaKm2(simple) - ringAreaKm2(dense)) < 0.01);
});

test('weightedKMeans is deterministic, keeps anchors fixed and follows the weight', () => {
  const pts = [
    { p: [106.80, 47.90] as LngLat, w: 1 },
    { p: [106.81, 47.91] as LngLat, w: 1 },
    { p: [106.95, 47.95] as LngLat, w: 50 },
    { p: [106.96, 47.96] as LngLat, w: 50 },
  ];
  const anchor: LngLat = [106.80, 47.90];
  const a = weightedKMeans(pts, 2, [anchor], 7);
  const b = weightedKMeans(pts, 2, [anchor], 7);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a[0][0] - anchor[0]) < 1e-9 && Math.abs(a[0][1] - anchor[1]) < 1e-9);
  assert.ok(a[1][0] > 106.9, 'free centre moves to the heavy cluster');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateResponse,
  etaRange,
  isRushHour,
  isWinterRoads,
  pointAlong,
  responseConditions,
  ROAD_FACTOR,
  type StationLike,
} from './response.ts';

const stations: StationLike[] = [
  { id: 'a', nameMn: 'A', nameEn: 'A', coordinates: [47.92, 106.9] },
  { id: 'b', nameMn: 'B', nameEn: 'B', coordinates: [47.95, 106.95] },
  { id: 'c', nameMn: 'C', nameEn: 'C', coordinates: [47.88, 106.8] },
  { id: 'd', nameMn: 'D', nameEn: 'D', coordinates: [48.1, 107.2] },
];
const hospitals = [
  { name: 'H1', lat: 47.93, lng: 106.91 },
  { name: 'H2', lat: 48.0, lng: 107.1 },
];

test('rush hour and winter windows use UB local time', () => {
  assert.equal(isRushHour(8), true);
  assert.equal(isRushHour(9), true);
  assert.equal(isRushHour(10), false);
  assert.equal(isRushHour(17), true);
  assert.equal(isRushHour(20), false);
  assert.equal(isWinterRoads(10), true); // Nov
  assert.equal(isWinterRoads(2), true); // Mar
  assert.equal(isWinterRoads(6), false); // Jul
  // 2026-07-15 01:30 UTC = 09:30 UB → rush, summer
  const c = responseConditions(new Date('2026-07-15T01:30:00Z'));
  assert.equal(c.ubHour, 9);
  assert.equal(c.rush, true);
  assert.equal(c.winter, false);
  // 2026-01-15 05:00 UTC = 13:00 UB → no rush, winter
  const w = responseConditions(new Date('2026-01-15T05:00:00Z'));
  assert.equal(w.ubHour, 13);
  assert.equal(w.rush, false);
  assert.equal(w.winter, true);
});

test('ETA is an integer range that widens in rush hour + winter', () => {
  const calm = responseConditions(new Date('2026-07-15T05:00:00Z'));
  const worst = responseConditions(new Date('2026-01-15T10:00:00Z')); // 18:00 UB, Jan
  const [l1, h1] = etaRange(6, calm);
  const [l2, h2] = etaRange(6, worst);
  assert.ok(Number.isInteger(l1) && Number.isInteger(h1));
  assert.ok(h1 > l1);
  assert.ok(l2 >= l1 && h2 > h1, `rush+winter ${l2}-${h2} should exceed ${l1}-${h1}`);
  // access penalty adds minutes
  const [, hp] = etaRange(6, calm, 3);
  assert.ok(hp > h1);
});

test('estimateResponse returns the 3 nearest stations sorted, estimated road km and nearest hospital', () => {
  const p: [number, number] = [106.905, 47.925];
  const r = estimateResponse(p, stations, hospitals, { date: new Date('2026-07-15T05:00:00Z') });
  assert.equal(r.options.length, 3);
  assert.deepEqual(
    r.options.map((o) => o.station.id),
    ['a', 'b', 'c']
  );
  for (const o of r.options) {
    assert.equal(o.roadMethod, 'estimated');
    assert.ok(Math.abs(o.roadKm - o.straightKm * ROAD_FACTOR) < 0.11);
  }
  assert.equal(r.hospital?.place.name, 'H1');
  assert.ok((r.hospital?.straightKm ?? 99) < 2);
});

test('pointAlong finds the length midpoint', () => {
  const m = pointAlong(
    [
      [0, 0],
      [0, 1],
      [0, 3],
    ],
    0.5
  );
  assert.ok(Math.abs(m[1] - 1.5) < 0.01);
});

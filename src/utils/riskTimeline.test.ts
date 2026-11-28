import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cityMean, commonHourCount, heatingBoost, scoresAtHour, scoresForMonth } from './riskTimeline';
import { parseHourlyBlock } from './hourlyForecast';
import type { KhorooData } from '../types';

const k = (id: string, districtId: string, riskScore: number, ger: number, population = 1000) =>
  ({ id, districtId, riskScore, gerHouseholdPercent: ger, population }) as unknown as KhorooData;

test('heatingBoost applies only in heating season during stove hours, scaled by ger share', () => {
  assert.equal(heatingBoost('2026-07-15T20:00', 100), 0, 'summer → no boost');
  assert.equal(heatingBoost('2026-12-15T13:00', 100), 0, 'midday → no boost');
  assert.equal(heatingBoost('2026-12-15T20:00', 100), 5);
  assert.equal(heatingBoost('2026-12-15T20:00', 0), 0, 'apartments → no boost');
});

test('parseHourlyBlock drops hours with missing temperature/humidity instead of inventing them', () => {
  const pts = parseHourlyBlock(
    {
      hourly: {
        time: ['2026-11-27T20:00', '2026-11-27T21:00', '2026-11-27T22:00'],
        temperature_2m: [-10, null, -12],
        relative_humidity_2m: [60, 55, 70],
        wind_speed_10m: [10, 12, 30],
        wind_direction_10m: [300, 310, 320],
        wind_gusts_10m: [15, 18, 45],
        precipitation: [0, 0, 0],
      },
    },
    3
  );
  assert.equal(pts.length, 2);
  assert.equal(pts[1].time, '2026-11-27T22:00');
  assert.ok(pts[1].spread > pts[0].spread, 'stronger wind → higher spread potential');
});

test('scoresAtHour rises with fire weather and falls back to the base score without data', () => {
  const base = [k('a', 'd1', 50, 80), k('b', 'd2', 50, 80)];
  const calm = { time: '2026-07-01T12:00', tempC: 10, rhPct: 90, windKmh: 2, windDirDeg: 0, gustKmh: 3, precipMm: 2, fwi: 10, spread: 5 };
  const dry = { ...calm, rhPct: 15, windKmh: 40, precipMm: 0, fwi: 90, spread: 85 };
  const calmScores = scoresAtHour(base, { d1: [calm] }, 0);
  const dryScores = scoresAtHour(base, { d1: [dry] }, 0);
  assert.ok(dryScores.get('a')! > calmScores.get('a')!);
  assert.equal(dryScores.get('b'), 50, 'district without forecast keeps base score');
  assert.equal(commonHourCount({ d1: [calm, dry], d2: [calm] }), 1);
});

test('scoresForMonth shifts relative to the annual mean and cityMean is population weighted', () => {
  const base = [k('a', 'd1', 50, 100, 3000), k('b', 'd1', 50, 0, 1000)];
  const cal = [
    { month: 1, riskScore: 80 },
    { month: 7, riskScore: 20 },
  ] as never[];
  const jan = scoresForMonth(base, cal, 1);
  const jul = scoresForMonth(base, cal, 7);
  assert.ok(jan.get('a')! > 50 && jul.get('a')! < 50);
  assert.ok(jan.get('a')! - 50 > jan.get('b')! - 50, 'ger-heavy khoroo is more seasonal');
  assert.equal(cityMean(base, new Map([['a', 60], ['b', 20]])), 50);
});

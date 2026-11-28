import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainKhorooDrivers, safetyTipsFor } from './riskExplain';
import { computeSynthesizedKhorooScore } from './riskEngine';
import type { KhorooData } from '../types';

const base = {
  id: 'x-1',
  districtId: 'bayanzurkh',
  khorooNumber: 1,
  nameMn: '1-р хороо',
  nameEn: 'Khoroo 1',
  center: [47.92, 106.99],
  population: 9000,
  households: 2400,
  gerHouseholdPercent: 80,
  apartmentHouseholdPercent: 20,
  riskScore: 70,
  riskLevel: 'high',
  primaryRiskFactorMn: '',
  primaryRiskFactorEn: '',
  fireHydrantCount: 3,
  roadAccessibility: 'Муу',
  avgResponseTimeMin: 14,
  historicalIncidents2024_2026: 10,
  photoUrl: '',
  landmarksMn: [],
  landmarksEn: [],
  isModelled: true,
  nearestStationKm: 4.2,
} as KhorooData;

test('driver points (without weather) add up to the synthesized score before clamping', () => {
  const drivers = explainKhorooDrivers(base);
  const sum = drivers.reduce((s, d) => s + d.points, 0);
  const expected = computeSynthesizedKhorooScore(base);
  assert.ok(Math.abs(sum - expected) <= 1, `sum=${sum} expected=${expected}`);
  assert.equal(drivers[0].key, 'ger', 'ger share dominates for an 80 % ger khoroo');
  assert.ok(drivers.find((d) => d.key === 'hydrant')?.provenance === 'DEMO', 'hydrant term is flagged DEMO');
});

test('weather driver is REAL and signed', () => {
  const hot = explainKhorooDrivers(base, { fireWeatherIndex: 90, windSpeedKmh: 40, humidityPercent: 15 });
  const wet = explainKhorooDrivers(base, { fireWeatherIndex: 10, windSpeedKmh: 3, humidityPercent: 95 });
  const h = hot.find((d) => d.key === 'weather')!;
  const w = wet.find((d) => d.key === 'weather')!;
  assert.equal(h.provenance, 'REAL');
  assert.ok(h.points > 0 && w.points < 0);
});

test('safety tips adapt to housing type and wind', () => {
  const ger = safetyTipsFor({ gerHouseholdPercent: 80, riskScore: 80 }, 30);
  const apt = safetyTipsFor({ gerHouseholdPercent: 5, riskScore: 30 });
  assert.ok(ger.some((t) => t.mn.includes('үнс')));
  assert.ok(ger.some((t) => t.mn.includes('Салхи')));
  assert.ok(apt.some((t) => t.mn.includes('залгуур')));
  assert.ok(ger.length <= 4 && apt.length <= 4);
});

/**
 * Guards for the ML honesty rules:
 *  - no target leakage through weather features,
 *  - spatial-temporal cross-validation is reported,
 *  - per-prediction contributions exist only for validated models,
 *  - DEMO rows can never influence a "real" model.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { UB_DISTRICTS, UB_KHOROOS, DEMO_HISTORICAL_INCIDENTS } from '../data/ubGeoData';
import type { HistoricalWeatherDay } from '../types';
import type { RawIncidentCandidate } from './mlDataFoundation';
import { buildSpatiotemporalPanel, trainAndEvaluateFireModel } from './mlModelEngine';
import { validateRealIncidentRow } from './mlDataFoundation';

const MONTHS = [
  '2024-01', '2024-02', '2024-03', '2024-04', '2024-05', '2024-06',
  '2024-07', '2024-08', '2024-09', '2024-10', '2024-11', '2024-12',
  '2025-01', '2025-02', '2025-03',
];

function strongDataset() {
  const districts = UB_DISTRICTS.slice(0, 8);
  const weather: HistoricalWeatherDay[] = [];
  for (const month of MONTHS) {
    const m = Number(month.slice(5, 7));
    const peak = m <= 4 || m >= 11;
    districts.forEach((d, dIdx) => {
      const hot = (peak && dIdx % 2 === 0) || m === 3 || m === 12;
      // two days per month with DIFFERENT weather, so a leaky join would be detectable
      for (const day of ['05', '20']) {
        weather.push({
          districtId: d.id,
          date: `${month}-${day}`,
          tempMeanC: peak ? -8 : 14,
          tempMaxC: hot ? (day === '05' ? 14 : 8) : -2,
          rhMinPct: hot ? (day === '05' ? 12 : 26) : 62,
          windMaxKmh: hot ? 38 : 10,
          precipSumMm: hot ? 0 : 4.5,
          vpdKpa: hot ? 1.45 : 0.25,
          droughtDays7d: hot ? 7 : 0,
          lag3dRhMin: hot ? 20 : 60,
          provider: 'open-meteo-archive',
        });
      }
    });
  }
  const byDistrict = new Map(
    districts.map((d) => [d.id, UB_KHOROOS.filter((k) => k.districtId === d.id).sort((a, b) => b.gerHouseholdPercent - a.gerHouseholdPercent)])
  );
  const incidents: RawIncidentCandidate[] = [];
  for (let i = 0; i < 260; i++) {
    const month = MONTHS[i % MONTHS.length];
    const m = Number(month.slice(5, 7));
    const peak = m <= 4 || m >= 11;
    const d = districts[peak ? i % 3 : i % districts.length];
    const list = byDistrict.get(d.id)!;
    const kh = list[i % Math.min(3, list.length)];
    incidents.push({
      id: `real-${i}`,
      date: `${month}-${String(1 + (i % 24)).padStart(2, '0')}`,
      districtId: d.id,
      khorooNumber: kh.khorooNumber,
      category: 'residential_ger',
      severity: 'moderate',
      causeGuessMn: 'Зуух',
      responseTimeMin: 12,
      lat: +(kh.center[0] + (i % 5) * 0.0007).toFixed(5),
      lng: +(kh.center[1] + (i % 7) * 0.0007).toFixed(5),
      dataOrigin: 'real',
    });
  }
  return { incidents, weather };
}

test('no target leakage: positive and negative rows of the same district-month share identical weather features', () => {
  const { incidents, weather } = strongDataset();
  const clean = incidents
    .map((r) => validateRealIncidentRow(r, '2026-04-01'))
    .filter((r): r is Extract<typeof r, { ok: true }> => r.ok)
    .map((r) => r.record);
  const { samples } = buildSpatiotemporalPanel(clean, weather);
  const WEATHER_IDX = [6, 7, 8, 9, 10];
  const byCell = new Map<string, { pos?: number[]; neg?: number[] }>();
  for (const s of samples) {
    const key = `${s.districtId}|${s.monthKey}`;
    const e = byCell.get(key) ?? {};
    const w = WEATHER_IDX.map((j) => s.features[j]);
    if (s.yBinary === 1) e.pos = w;
    else e.neg = w;
    byCell.set(key, e);
  }
  let compared = 0;
  for (const { pos, neg } of byCell.values()) {
    if (!pos || !neg) continue;
    assert.deepEqual(pos, neg);
    compared += 1;
  }
  assert.ok(compared > 5, `compared ${compared} district-months`);
});

test('validated model reports spatial + temporal cross-validation and per-prediction contributions', () => {
  const { incidents, weather } = strongDataset();
  const a = trainAndEvaluateFireModel({ rawIncidents: incidents, historicalWeather: weather, maxDateIso: '2026-04-01' });
  const cv = a.metrics.crossValidation!;
  assert.ok(cv.temporal.folds >= 2, 'temporal folds');
  assert.ok(cv.spatial.folds >= 2, 'spatial folds');
  assert.ok(Number.isFinite(cv.temporal.rocAuc.mean) && Number.isFinite(cv.temporal.rocAuc.sd));
  assert.ok(a.metrics.split && a.metrics.split.calibrationMonths[0] < a.metrics.valDateRange[0], 'calibration precedes validation');
  if (a.gatePassed) {
    const c = Object.values(a.khorooContributions ?? {})[0];
    assert.ok(c && c.length > 0 && typeof c[0].logit === 'number');
  } else {
    assert.equal(a.khorooContributions, undefined);
  }
});

test('DEMO rows never enter real training — appending them changes nothing', () => {
  const { incidents, weather } = strongDataset();
  const demoAsCandidates: RawIncidentCandidate[] = DEMO_HISTORICAL_INCIDENTS.map((d) => ({
    id: d.id,
    date: d.date,
    districtId: d.districtId,
    khorooNumber: d.khoroo,
    category: d.category,
    severity: d.severity,
    causeGuessMn: d.causeGuessMn,
    responseTimeMin: 10,
    lat: d.coordinates[0],
    lng: d.coordinates[1],
    isDemo: true,
    dataOrigin: 'demo',
  }));
  // A malicious/accidental row claiming dataOrigin real but isDemo true must also be dropped.
  const smuggled = { ...demoAsCandidates[0], id: 'smuggled', isDemo: true, dataOrigin: 'real' as const };
  const base = trainAndEvaluateFireModel({ rawIncidents: incidents, historicalWeather: weather, maxDateIso: '2026-04-01' });
  const mixed = trainAndEvaluateFireModel({
    rawIncidents: [...incidents, ...demoAsCandidates, smuggled],
    historicalWeather: weather,
    maxDateIso: '2026-04-01',
  });
  assert.deepEqual(mixed.weights.coefficients, base.weights.coefficients);
  assert.equal(mixed.metrics.totalSamples, base.metrics.totalSamples);

  const onlyDemo = trainAndEvaluateFireModel({ rawIncidents: demoAsCandidates, historicalWeather: weather, maxDateIso: '2026-04-01' });
  assert.equal(onlyDemo.status, 'insufficient_data');
  assert.equal(onlyDemo.khorooProbabilities, undefined);
});

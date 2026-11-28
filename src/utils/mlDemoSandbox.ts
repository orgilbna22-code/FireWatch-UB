/**
 * DEMO sandbox for the ML page: generates a SYNTHETIC incident history from a
 * known ("hidden") rule, then runs the real fit/calibrate/evaluate pipeline on
 * it. Purpose: show students how the pipeline works and that it can recover a
 * known signal — NOT to say anything about real fires in Ulaanbaatar.
 *
 * Nothing produced here is ever sent to the server, stored, or used by the
 * risk map. Every number from it is labelled DEMO in the UI.
 */
import type { HistoricalWeatherDay, KhorooData, MlModelArtifact } from '../types';
import { buildSpatiotemporalPanel, fitEvaluatePanel } from './mlModelEngine.ts';
import type { NormalizedRealIncident } from './mlDataFoundation.ts';
import { UB_KHOROOS } from '../data/ubGeoData.ts';

/** The rule used to synthesize fires (logit of P(≥1 fire in a khoroo-month)). */
export const HIDDEN_TRUTH = {
  intercept: -3.4,
  gerShare: 1.9,
  heatingSeason: 1.2,
  dryAir: 0.9,
  wind: 0.5,
};

/**
 * Rough monthly UB climatology used ONLY to make the synthetic weather look
 * plausible (temperature max °C, RH min %, wind max km/h). Approximate, DEMO.
 */
const CLIMATE: Record<number, [number, number, number]> = {
  1: [-15, 55, 14],
  2: [-10, 45, 16],
  3: [0, 30, 22],
  4: [10, 22, 28],
  5: [18, 20, 26],
  6: [23, 30, 20],
  7: [25, 40, 16],
  8: [23, 42, 15],
  9: [16, 33, 18],
  10: [6, 30, 20],
  11: [-5, 45, 17],
  12: [-13, 55, 14],
};

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface SandboxResult {
  artifact: MlModelArtifact;
  incidentCount: number;
  khorooMonths: number;
  months: string[];
  hidden: typeof HIDDEN_TRUTH;
}

export function runDemoSandbox(seed = 20261127, khoroos: KhorooData[] = UB_KHOROOS): SandboxResult {
  const rand = rng(seed);
  const months: string[] = [];
  for (let y = 2023; y <= 2025; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, '0')}`);

  const districts = Array.from(new Set(khoroos.map((k) => k.districtId)));
  const weather: HistoricalWeatherDay[] = [];
  const wxByKey = new Map<string, { t: number; rh: number; w: number }>();
  for (const month of months) {
    const m = Number(month.slice(5));
    const [t, rh, w] = CLIMATE[m];
    for (const d of districts) {
      const jitter = () => (rand() - 0.5) * 2;
      const wx = { t: t + jitter() * 4, rh: Math.max(8, rh + jitter() * 10), w: Math.max(3, w + jitter() * 6) };
      wxByKey.set(`${d}|${month}`, wx);
      weather.push({
        districtId: d,
        date: `${month}-15`,
        tempMeanC: wx.t - 6,
        tempMaxC: wx.t,
        rhMinPct: wx.rh,
        windMaxKmh: wx.w,
        precipSumMm: m >= 6 && m <= 8 ? 3 : 0.3,
        vpdKpa: Math.max(0.05, 0.6 * (1 - wx.rh / 100) * Math.exp((17.27 * wx.t) / (wx.t + 237.3))),
        droughtDays7d: wx.rh < 30 ? 6 : 2,
        lag3dRhMin: wx.rh,
        provider: 'synthetic-demo',
      });
    }
  }

  const incidents: NormalizedRealIncident[] = [];
  let n = 0;
  for (const month of months) {
    const m = Number(month.slice(5));
    const heating = m >= 10 || m <= 4 ? 1 : 0;
    for (const k of khoroos) {
      const wx = wxByKey.get(`${k.districtId}|${month}`)!;
      const z =
        HIDDEN_TRUTH.intercept +
        HIDDEN_TRUTH.gerShare * (k.gerHouseholdPercent / 100) +
        HIDDEN_TRUTH.heatingSeason * heating +
        HIDDEN_TRUTH.dryAir * ((100 - wx.rh) / 100) +
        HIDDEN_TRUTH.wind * Math.min(1, wx.w / 40);
      if (rand() < sigmoid(z)) {
        n += 1;
        const day = String(1 + Math.floor(rand() * 27)).padStart(2, '0');
        incidents.push({
          id: `demo-sandbox-${n}`,
          date: `${month}-${day}`,
          monthKey: month,
          districtId: k.districtId,
          khorooNumber: k.khorooNumber,
          category: k.gerHouseholdPercent > 40 ? 'residential_ger' : 'residential_apt',
          severity: 'moderate',
          causeGuessMn: 'Синтетик (демо)',
          responseTimeMin: k.avgResponseTimeMin,
          lat: k.center[0],
          lng: k.center[1],
          canonicalKey: `demo-${n}`,
        });
      }
    }
  }

  const { samples, weatherMatchedPct } = buildSpatiotemporalPanel(incidents, weather, khoroos);
  const uniqueMonths = Array.from(new Set(samples.map((s) => s.monthKey))).sort();
  const nowIso = new Date().toISOString();
  const artifact = fitEvaluatePanel({
    samples,
    uniqueMonths,
    priorRows: incidents,
    khoroos,
    districtLiveWeather: {},
    maxDateIso: '2026-01-01',
    weatherMatchedPct,
    nowIso,
    modelVersion: `demo-sandbox-${nowIso.slice(0, 10)}`,
  });
  return { artifact, incidentCount: incidents.length, khorooMonths: samples.length, months: uniqueMonths, hidden: HIDDEN_TRUTH };
}

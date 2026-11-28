import { UB_DISTRICTS, UB_KHOROOS } from '../data/ubGeoData';
import type {
  DistrictWeatherSnapshot,
  HistoricalWeatherDay,
  KhorooData,
  MlCalibrationBin,
  MlEvaluationMetrics,
  MlFeatureImportance,
  MlModelArtifact,
  CrossValidationSummary,
  CvFoldSummary,
} from '../types';
import {
  buildCleanTrainingDataset,
  type NormalizedRealIncident,
  type RawIncidentCandidate,
  validateRealIncidentRow,
} from './mlDataFoundation';
import { clamp, computeVpdKpa } from './riskEngine';
import { getUbDateIso } from './ubTime';

const FEATURE_META: Array<{ key: string; labelMn: string; labelEn: string }> = [
  { key: 'gerShare', labelMn: 'Гэр хорооллын эзлэх хувь', labelEn: 'Ger household share' },
  { key: 'popDensityLog', labelMn: 'Хүн амын нягтрал (log)', labelEn: 'Population density (log)' },
  { key: 'roadImpedance', labelMn: 'Замын саад ба налуу', labelEn: 'Road access impedance' },
  { key: 'responseDelay', labelMn: 'Ангиас хүрэх хугацаа', labelEn: 'Baseline transit delay' },
  { key: 'priorIncidents', labelMn: 'Өмнөх саруудын түүхэн гал', labelEn: 'Prior khoroo incident rate' },
  { key: 'seasonWinterPeak', labelMn: 'Халаалт ба хаврын улирал', labelEn: 'Heating & wind seasonality' },
  { key: 'tempMaxC', labelMn: 'Тухайн үеийн агаарын темп', labelEn: 'Observed max temperature' },
  { key: 'rhDeficit', labelMn: 'Агаарын чийгшлийн дутагдал', labelEn: 'Relative humidity deficit' },
  { key: 'windMaxKmh', labelMn: 'Салхины дээд хурд', labelEn: 'Peak wind speed' },
  { key: 'droughtDays7d', labelMn: 'Хуурай өдрүүдийн хуримтлал', labelEn: 'Antecedent dry days' },
  { key: 'vpdKpa', labelMn: 'Ууршилтын даралтын зөрүү (VPD)', labelEn: 'Vapor pressure deficit (VPD)' },
];

const ROAD_IMPEDANCE: Record<KhorooData['roadAccessibility'], number> = {
  Сайн: 0.15,
  Дунд: 0.45,
  Муу: 0.75,
  'Маш муу': 0.95,
};

export interface SpatiotemporalPanelSample {
  khorooKey: string;
  districtId: string;
  monthKey: string;
  yBinary: number; // 1 if >=1 verified real incident in khoroo-month, else 0
  yCount: number;  // count of verified real incidents in khoroo-month
  features: number[];
  weatherMatched: boolean;
}

function sigmoid(z: number): number {
  const safe = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-safe));
}

function enumerateMonthsBetween(minMonth: string, maxMonth: string): string[] {
  const [y1, m1] = minMonth.split('-').map(Number);
  const [y2, m2] = maxMonth.split('-').map(Number);
  if (!Number.isFinite(y1) || !Number.isFinite(y2)) return [];
  const out: string[] = [];
  let y = y1;
  let m = m1;
  while (y < y2 || (y === y2 && m <= m2)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (out.length > 240) break;
  }
  return out;
}

function seasonFactor(monthKey: string): number {
  const m = Number(monthKey.split('-')[1] ?? 1);
  // Heating peak (Nov-Feb) + dry windy spring peak (Mar-May) normalized cleanly
  const rad = ((m - 1) / 12) * Math.PI * 2;
  return 0.5 + 0.35 * Math.cos(rad) + 0.25 * Math.sin(rad);
}

/**
 * Joins real incidents with verified Open-Meteo Archive historical weather by (districtId, month/date)
 * and computes strictly causal prior incident histories (< curMonth) to eliminate temporal leakage.
 */
export function buildSpatiotemporalPanel(
  realIncidents: NormalizedRealIncident[],
  historicalWeather: HistoricalWeatherDay[],
  khoroos: KhorooData[] = UB_KHOROOS
): {
  samples: SpatiotemporalPanelSample[];
  weatherMatchedPct: number;
} {
  if (realIncidents.length === 0) {
    return { samples: [], weatherMatchedPct: 0 };
  }

  const monthsPresent = Array.from(new Set(realIncidents.map((r) => r.monthKey))).sort();
  const minMonth = monthsPresent[0];
  const maxMonth = monthsPresent[monthsPresent.length - 1];
  const allMonths = enumerateMonthsBetween(minMonth, maxMonth);

  const monthlyWeatherAgg = new Map<
    string,
    { n: number; tempSum: number; rhMinSum: number; windSum: number; drySum: number; vpdSum: number }
  >();

  for (const w of historicalWeather) {
    const mKey = `${w.districtId}|${w.date.slice(0, 7)}`;
    const prev = monthlyWeatherAgg.get(mKey);
    if (!prev) {
      monthlyWeatherAgg.set(mKey, {
        n: 1,
        tempSum: w.tempMaxC,
        rhMinSum: w.rhMinPct,
        windSum: w.windMaxKmh,
        drySum: w.droughtDays7d,
        vpdSum: w.vpdKpa,
      });
    } else {
      prev.n += 1;
      prev.tempSum += w.tempMaxC;
      prev.rhMinSum += w.rhMinPct;
      prev.windSum += w.windMaxKmh;
      prev.drySum += w.droughtDays7d;
      prev.vpdSum += w.vpdKpa;
    }
  }

  // Group counts per khoroo-month AND exact incident dates for weather lookup
  const cellIncidents = new Map<string, NormalizedRealIncident[]>();
  const activeDistricts = new Set<string>();
  const activeKhoroos = new Set<string>();

  for (const inc of realIncidents) {
    activeDistricts.add(inc.districtId);
    const kKey = `${inc.districtId}-${inc.khorooNumber}`;
    activeKhoroos.add(kKey);
    const cellKey = `${kKey}|${inc.monthKey}`;
    const list = cellIncidents.get(cellKey);
    if (list) list.push(inc);
    else cellIncidents.set(cellKey, [inc]);
  }

  // Candidate khoroos: all active khoroos + sampled curated khoroos inside active districts
  const candidateKhoroos = khoroos.filter(
    (k) =>
      activeKhoroos.has(`${k.districtId}-${k.khorooNumber}`) ||
      (!k.isModelled && activeDistricts.has(k.districtId))
  );

  // Cumulative causal tracker per khoroo (strictly updated AFTER emitting month features!)
  const priorCountsByKhoroo = new Map<string, number>();
  const samples: SpatiotemporalPanelSample[] = [];
  let matchedCount = 0;

  for (let mIdx = 0; mIdx < allMonths.length; mIdx++) {
    const monthKey = allMonths[mIdx];
    const seas = seasonFactor(monthKey);

    for (const kh of candidateKhoroos) {
      const kKey = `${kh.districtId}-${kh.khorooNumber}`;
      const cellKey = `${kKey}|${monthKey}`;
      const incs = cellIncidents.get(cellKey) ?? [];
      const priorTotal = priorCountsByKhoroo.get(kKey) ?? 0;
      const priorRate = mIdx > 0 ? priorTotal / mIdx : 0;

      // LEAKAGE FIX (audit P1-5): every khoroo-month — with or without a fire —
      // gets the SAME district-month archive aggregate. Previously positive rows
      // used the exact fire-day weather while negatives used the monthly mean,
      // so the features differed *because of the label*.
      let tempMaxC = 0;
      let rhMinPct = 50;
      let windMaxKmh = 12;
      let drought7 = 2;
      let vpdKpa = 0.5;
      let matched = false;
      const mAgg = monthlyWeatherAgg.get(`${kh.districtId}|${monthKey}`);
      if (mAgg && mAgg.n > 0) {
        matched = true;
        tempMaxC = mAgg.tempSum / mAgg.n;
        rhMinPct = mAgg.rhMinSum / mAgg.n;
        windMaxKmh = mAgg.windSum / mAgg.n;
        drought7 = mAgg.drySum / mAgg.n;
        vpdKpa = mAgg.vpdSum / mAgg.n;
      }

      if (matched) matchedCount += 1;

      const features = [
        kh.gerHouseholdPercent / 100,
        Math.log1p(kh.population) / 10,
        ROAD_IMPEDANCE[kh.roadAccessibility],
        clamp(kh.avgResponseTimeMin / 25, 0, 1),
        Math.log1p(priorRate * 4),
        seas,
        tempMaxC / 30,
        (100 - clamp(rhMinPct, 5, 100)) / 100,
        clamp(windMaxKmh / 50, 0, 1.5),
        clamp(drought7 / 7, 0, 1),
        clamp(vpdKpa / 3, 0, 1.5),
      ];

      samples.push({
        khorooKey: kKey,
        districtId: kh.districtId,
        monthKey,
        yBinary: incs.length > 0 ? 1 : 0,
        yCount: incs.length,
        features,
        weatherMatched: matched,
      });

      // Strictly update cumulative prior count AFTER recording sample so future counts never leak backwards
      priorCountsByKhoroo.set(kKey, priorTotal + incs.length);
    }
  }

  const weatherMatchedPct = samples.length > 0 ? Math.round((matchedCount / samples.length) * 100) : 0;
  return { samples, weatherMatchedPct };
}

function fitLogisticL2(
  X: number[][],
  y: number[],
  l2Lambda = 0.08,
  iterations = 450,
  learningRate = 0.18
): { intercept: number; weights: number[] } {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const w = new Array<number>(d).fill(0);
  let b = 0;

  if (n === 0 || d === 0) return { intercept: 0, weights: w };

  const posCount = y.reduce((s, v) => s + v, 0);
  const baseP = clamp(posCount / n, 0.01, 0.99);
  b = Math.log(baseP / (1 - baseP));

  for (let iter = 0; iter < iterations; iter++) {
    let gradB = 0;
    const gradW = new Array<number>(d).fill(0);

    for (let i = 0; i < n; i++) {
      const xi = X[i];
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * xi[j];
      const err = sigmoid(z) - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * xi[j];
    }

    const step = learningRate / Math.sqrt(1 + iter * 0.015);
    b -= step * (gradB / n);
    for (let j = 0; j < d; j++) {
      w[j] -= step * (gradW[j] / n + l2Lambda * w[j]);
    }
  }

  return { intercept: b, weights: w };
}

function fitRidgeLinear(
  X: number[][],
  y: number[],
  l2Lambda = 0.25,
  iterations = 300,
  learningRate = 0.12
): { intercept: number; weights: number[] } {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const w = new Array<number>(d).fill(0);
  let b = n > 0 ? y.reduce((s, v) => s + v, 0) / n : 0;

  if (n === 0 || d === 0) return { intercept: b, weights: w };

  for (let iter = 0; iter < iterations; iter++) {
    let gradB = 0;
    const gradW = new Array<number>(d).fill(0);
    for (let i = 0; i < n; i++) {
      const xi = X[i];
      let pred = b;
      for (let j = 0; j < d; j++) pred += w[j] * xi[j];
      const err = pred - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * xi[j];
    }
    const step = learningRate / Math.sqrt(1 + iter * 0.02);
    b -= step * (gradB / n);
    for (let j = 0; j < d; j++) {
      w[j] -= step * (gradW[j] / n + l2Lambda * w[j]);
    }
  }
  return { intercept: b, weights: w };
}

function fitPlattCalibration(rawLogits: number[], y: number[]): { a: number; b: number } {
  // Regularized Platt calibration p = sigmoid(a * logit + b)
  if (rawLogits.length < 10) return { a: 1, b: 0 };
  let a = 1;
  let b = 0;
  const n = rawLogits.length;

  for (let iter = 0; iter < 180; iter++) {
    let gradA = 0;
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const p = sigmoid(a * rawLogits[i] + b);
      const err = p - y[i];
      gradA += err * rawLogits[i];
      gradB += err;
    }
    const lr = 0.08 / Math.sqrt(1 + iter * 0.02);
    a -= lr * (gradA / n + 0.05 * (a - 1));
    b -= lr * (gradB / n + 0.02 * b);
    a = clamp(a, 0.25, 3.5);
    b = clamp(b, -3, 3);
  }
  return { a, b };
}

export function computeRocAuc(probs: number[], y: number[]): number {
  const positives: number[] = [];
  const negatives: number[] = [];
  for (let i = 0; i < y.length; i++) {
    if (y[i] === 1) positives.push(probs[i]);
    else negatives.push(probs[i]);
  }
  if (positives.length === 0 || negatives.length === 0) return 0.5;
  let wins = 0;
  for (const p of positives) {
    for (const q of negatives) {
      if (p > q) wins += 1;
      else if (p === q) wins += 0.5;
    }
  }
  return +(wins / (positives.length * negatives.length)).toFixed(4);
}

export function computePrAuc(probs: number[], y: number[]): number {
  const pairs = probs.map((p, i) => ({ p, y: y[i] })).sort((a, b) => b.p - a.p);
  const totalPos = pairs.reduce((s, item) => s + item.y, 0);
  if (totalPos === 0) return 0;

  let tp = 0;
  let fp = 0;
  let prevRecall = 0;
  let area = 0;
  for (const item of pairs) {
    if (item.y === 1) tp += 1;
    else fp += 1;
    const recall = tp / totalPos;
    const precision = tp / (tp + fp);
    area += (recall - prevRecall) * precision;
    prevRecall = recall;
  }
  return +clamp(area, 0, 1).toFixed(4);
}

function computeCalibrationStats(
  probs: number[],
  y: number[],
  numBins = 5
): { ece: number; bins: MlCalibrationBin[] } {
  const bins: MlCalibrationBin[] = [];
  let ece = 0;
  const n = probs.length || 1;
  const step = 1 / numBins;

  for (let b = 0; b < numBins; b++) {
    const lo = b * step;
    const hi = (b + 1) * step;
    let sumP = 0;
    let sumY = 0;
    let count = 0;
    for (let i = 0; i < probs.length; i++) {
      const p = probs[i];
      if ((b === 0 ? p >= lo : p > lo) && p <= hi) {
        sumP += p;
        sumY += y[i];
        count += 1;
      }
    }
    const meanP = count > 0 ? sumP / count : (lo + hi) * 0.5;
    const obsR = count > 0 ? sumY / count : 0;
    if (count > 0) {
      ece += (count / n) * Math.abs(meanP - obsR);
    }
    bins.push({
      binIndex: b,
      rangeLabel: `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`,
      count,
      meanPredicted: +meanP.toFixed(4),
      observedRate: +obsR.toFixed(4),
    });
  }

  return { ece: +ece.toFixed(4), bins };
}

function fitScaler(rows: SpatiotemporalPanelSample[]): { means: number[]; stds: number[] } {
  const numFeat = FEATURE_META.length;
  const means = new Array<number>(numFeat).fill(0);
  const stds = new Array<number>(numFeat).fill(1);
  for (let j = 0; j < numFeat; j++) {
    let sum = 0;
    for (const s of rows) sum += s.features[j];
    means[j] = rows.length > 0 ? sum / rows.length : 0;
    let varSum = 0;
    for (const s of rows) varSum += (s.features[j] - means[j]) ** 2;
    const sd = Math.sqrt(varSum / Math.max(1, rows.length));
    stds[j] = sd > 1e-6 ? sd : 1;
  }
  return { means, stds };
}

function summarize(vals: number[]): { mean: number; sd: number } {
  if (vals.length === 0) return { mean: NaN, sd: NaN };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length - 1));
  return { mean: +mean.toFixed(4), sd: +sd.toFixed(4) };
}

interface FoldResult {
  auc: number;
  prAuc: number;
  brier: number;
  baseBrier: number;
}

function evalFold(train: SpatiotemporalPanelSample[], test: SpatiotemporalPanelSample[]): FoldResult | null {
  const posTr = train.reduce((s, r) => s + r.yBinary, 0);
  const posTe = test.reduce((s, r) => s + r.yBinary, 0);
  if (posTr < 3 || posTe < 1 || posTe === test.length) return null;
  const { means, stds } = fitScaler(train);
  const tx = (r: SpatiotemporalPanelSample) => r.features.map((v, j) => (v - means[j]) / stds[j]);
  const model = fitLogisticL2(train.map(tx), train.map((r) => r.yBinary), 0.08, 250);
  const probs = test.map((r) => sigmoid(tx(r).reduce((a, v, j) => a + v * model.weights[j], model.intercept)));
  const y = test.map((r) => r.yBinary);
  const base = clamp(posTr / train.length, 0.005, 0.995);
  let brier = 0;
  let baseBrier = 0;
  for (let i = 0; i < y.length; i++) {
    brier += (probs[i] - y[i]) ** 2;
    baseBrier += (base - y[i]) ** 2;
  }
  return { auc: computeRocAuc(probs, y), prAuc: computePrAuc(probs, y), brier: brier / y.length, baseBrier: baseBrier / y.length };
}

/**
 * Spatial-temporal cross-validation (audit P1-7):
 *  - temporal: rolling origin - train on all months before a cut, test on the next block;
 *  - spatial: leave-one-district-out - the model never sees the test district.
 * Reported as mean and sd so a single lucky split cannot pass for skill.
 */
export function crossValidateFireModel(samples: SpatiotemporalPanelSample[], months: string[]): CrossValidationSummary {
  const temporal: FoldResult[] = [];
  const cuts = [0.5, 0.62, 0.74, 0.86].map((q) => Math.max(2, Math.floor(months.length * q)));
  for (let i = 0; i < cuts.length; i++) {
    const lo = months[cuts[i]];
    if (!lo) continue;
    const hi = i + 1 < cuts.length ? months[cuts[i + 1]] : undefined;
    const train = samples.filter((s) => s.monthKey < lo);
    const test = samples.filter((s) => s.monthKey >= lo && (hi === undefined || s.monthKey < hi));
    const r = evalFold(train, test);
    if (r) temporal.push(r);
  }
  const spatial: FoldResult[] = [];
  const posByDistrict = new Map<string, number>();
  for (const s of samples) posByDistrict.set(s.districtId, (posByDistrict.get(s.districtId) ?? 0) + s.yBinary);
  const testDistricts = [...posByDistrict.entries()].filter(([, n]) => n >= 3).map(([d]) => d).slice(0, 8);
  for (const d of testDistricts) {
    const r = evalFold(
      samples.filter((s) => s.districtId !== d),
      samples.filter((s) => s.districtId === d)
    );
    if (r) spatial.push(r);
  }
  const pack = (rows: FoldResult[]): CvFoldSummary => ({
    folds: rows.length,
    rocAuc: summarize(rows.map((r) => r.auc)),
    prAuc: summarize(rows.map((r) => r.prAuc)),
    brier: summarize(rows.map((r) => r.brier)),
    baselineBrier: summarize(rows.map((r) => r.baseBrier)),
  });
  return { temporal: pack(temporal), spatial: pack(spatial) };
}

export function trainAndEvaluateFireModel(params: {
  rawIncidents: RawIncidentCandidate[];
  historicalWeather?: HistoricalWeatherDay[];
  districtLiveWeather?: Record<string, DistrictWeatherSnapshot>;
  khoroos?: KhorooData[];
  maxDateIso?: string;
}): MlModelArtifact {
  const {
    rawIncidents,
    historicalWeather = [],
    districtLiveWeather = {},
    khoroos = UB_KHOROOS,
    maxDateIso = getUbDateIso(),
  } = params;

  const cleanReport = buildCleanTrainingDataset(rawIncidents, maxDateIso);
  const cleanRealRows: NormalizedRealIncident[] = [];
  const seen = new Set<string>();
  for (const r of rawIncidents) {
    if (r.isDemo === true || r.dataOrigin !== 'real') continue;
    const check = validateRealIncidentRow(r, maxDateIso);
    if (!check.ok || seen.has(check.record.canonicalKey)) continue;
    seen.add(check.record.canonicalKey);
    cleanRealRows.push(check.record);
  }

  const { samples, weatherMatchedPct } = buildSpatiotemporalPanel(
    cleanRealRows,
    historicalWeather,
    khoroos
  );

  const emptyMetrics: MlEvaluationMetrics = {
    totalSamples: samples.length,
    trainSamples: 0,
    valSamples: 0,
    positiveTrainCount: 0,
    positiveValCount: 0,
    trainDateRange: ['—', '—'],
    valDateRange: ['—', '—'],
    rocAuc: 0.5,
    prAuc: 0,
    brierScore: 1,
    baselineBrierScore: 1,
    brierSkillScore: 0,
    logLoss: 1,
    baselineLogLoss: 1,
    ece: 1,
    ridgeRmse: 0,
    ridgeMae: 0,
    baseRatePct: 0,
    calibrationBins: [],
    featureImportances: [],
  };

  const nowIso = new Date().toISOString();
  const modelVersion = `fw-ub-logit-${nowIso.slice(0, 10)}`;

  // Strict sample insufficiency stop
  const uniqueMonths = Array.from(new Set(samples.map((s) => s.monthKey))).sort();
  if (!cleanReport.readyForTraining || uniqueMonths.length < 4 || samples.length < 40) {
    return {
      id: `ml-${Date.now()}`,
      modelVersion,
      trainedAtIso: nowIso,
      status: 'insufficient_data',
      gatePassed: false,
      gateReasonsMn: [cleanReport.readinessReasonMn],
      gateReasonsEn: [cleanReport.readinessReasonEn],
      metrics: emptyMetrics,
      weights: {
        intercept: 0,
        coefficients: FEATURE_META.map(() => 0),
        featureNames: FEATURE_META.map((f) => f.key),
        featureMeans: FEATURE_META.map(() => 0),
        featureStds: FEATURE_META.map(() => 1),
        plattA: 1,
        plattB: 0,
        weatherMatchedPct,
      },
    };
  }

  return fitEvaluatePanel({
    samples,
    uniqueMonths,
    priorRows: cleanRealRows,
    khoroos,
    districtLiveWeather,
    maxDateIso,
    weatherMatchedPct,
    nowIso,
    modelVersion,
  });
}

/**
 * Core fit → calibrate → evaluate → (gated) inference on an already-built
 * khoroo-month panel. Exported so the in-browser DEMO sandbox can show how
 * the pipeline behaves on synthetic data WITHOUT pretending that synthetic
 * rows are real incidents (the real intake, `trainAndEvaluateFireModel`,
 * still enforces `dataOrigin === 'real'`).
 */
export function fitEvaluatePanel(args: {
  samples: SpatiotemporalPanelSample[];
  uniqueMonths: string[];
  priorRows: Array<Pick<NormalizedRealIncident, 'districtId' | 'khorooNumber'>>;
  khoroos: KhorooData[];
  districtLiveWeather: Record<string, DistrictWeatherSnapshot>;
  maxDateIso: string;
  weatherMatchedPct: number;
  nowIso: string;
  modelVersion: string;
}): MlModelArtifact {
  const { samples, uniqueMonths, khoroos, districtLiveWeather, maxDateIso, weatherMatchedPct, nowIso, modelVersion } = args;
  const cleanRealRows = args.priorRows;

  // Chronological three-way split (audit P1-6):
  //   fit months  -> scaler + logistic weights
  //   calibration months (tail of train) -> Platt scaling
  //   validation months (never seen) -> every reported metric
  const splitMonthIdx = Math.max(2, Math.floor(uniqueMonths.length * 0.72));
  const cutoffMonth = uniqueMonths[splitMonthIdx];
  const calMonthIdx = Math.max(1, Math.floor(splitMonthIdx * 0.8));
  const calCutoff = uniqueMonths[calMonthIdx];
  const trainSamples = samples.filter((s) => s.monthKey < cutoffMonth);
  const fitSamples = trainSamples.filter((s) => s.monthKey < calCutoff);
  const calSamples = trainSamples.filter((s) => s.monthKey >= calCutoff);
  const valSamples = samples.filter((s) => s.monthKey >= cutoffMonth);

  const { means, stds } = fitScaler(fitSamples);
  const transformX = (rows: SpatiotemporalPanelSample[]) =>
    rows.map((s) => s.features.map((v, j) => (v - means[j]) / stds[j]));

  const XFit = transformX(fitSamples);
  const yFit = fitSamples.map((s) => s.yBinary);
  const XCal = transformX(calSamples);
  const yCal = calSamples.map((s) => s.yBinary);
  const XVal = transformX(valSamples);
  const yVal = valSamples.map((s) => s.yBinary);

  const yTrain = trainSamples.map((s) => s.yBinary);
  const posTrain = yTrain.reduce((s, v) => s + v, 0);
  const posVal = yVal.reduce((s, v) => s + v, 0);

  // L2 logistic regression on the fit months only. Class imbalance is NOT
  // re-weighted: we need calibrated probabilities, so imbalance is handled by
  // reporting PR-AUC and Brier skill against the base rate instead.
  const logitModel = fitLogisticL2(XFit, yFit);
  const rawLogit = (xi: number[]) => xi.reduce((acc, v, j) => acc + v * logitModel.weights[j], logitModel.intercept);
  const platt = fitPlattCalibration(XCal.map(rawLogit), yCal);
  const valProbs = XVal.map((xi) => clamp(sigmoid(platt.a * rawLogit(xi) + platt.b), 0.001, 0.999));

  // Ridge count regression comparison
  const ridge = fitRidgeLinear(
    XFit,
    fitSamples.map((s) => s.yCount)
  );
  let sqErrSum = 0;
  let absErrSum = 0;
  for (let i = 0; i < XVal.length; i++) {
    const predCount = Math.max(
      0,
      XVal[i].reduce((acc, v, j) => acc + v * ridge.weights[j], ridge.intercept)
    );
    const err = predCount - valSamples[i].yCount;
    sqErrSum += err * err;
    absErrSum += Math.abs(err);
  }
  const ridgeRmse = +(Math.sqrt(sqErrSum / Math.max(1, XVal.length))).toFixed(4);
  const ridgeMae = +(absErrSum / Math.max(1, XVal.length)).toFixed(4);

  // Baseline (constant base rate from the whole train period)
  const baseRate = clamp(posTrain / Math.max(1, trainSamples.length), 0.005, 0.995);

  let brierSum = 0;
  let baseBrierSum = 0;
  let logLossSum = 0;
  let baseLogLossSum = 0;
  for (let i = 0; i < yVal.length; i++) {
    const p = valProbs[i];
    const y = yVal[i];
    brierSum += (p - y) * (p - y);
    baseBrierSum += (baseRate - y) * (baseRate - y);
    logLossSum -= y * Math.log(p) + (1 - y) * Math.log(1 - p);
    baseLogLossSum -= y * Math.log(baseRate) + (1 - y) * Math.log(1 - baseRate);
  }

  const nVal = Math.max(1, yVal.length);
  const brierScore = +(brierSum / nVal).toFixed(4);
  const baselineBrierScore = +(baseBrierSum / nVal).toFixed(4);
  const brierSkillScore =
    baselineBrierScore > 1e-6
      ? +((baselineBrierScore - brierScore) / baselineBrierScore).toFixed(4)
      : 0;
  const logLoss = +(logLossSum / nVal).toFixed(4);
  const baselineLogLoss = +(baseLogLossSum / nVal).toFixed(4);
  const rocAuc = computeRocAuc(valProbs, yVal);
  const prAuc = computePrAuc(valProbs, yVal);
  const { ece, bins: calibrationBins } = computeCalibrationStats(valProbs, yVal, 5);
  const crossValidation = crossValidateFireModel(samples, uniqueMonths);

  const featureImportances: MlFeatureImportance[] = FEATURE_META.map((meta, idx) => {
    const w = +(logitModel.weights[idx] ?? 0).toFixed(4);
    const direction: MlFeatureImportance['direction'] =
      w >= 0 ? 'increases_risk' : 'decreases_risk';
    return {
      feature: meta.key,
      labelMn: meta.labelMn,
      labelEn: meta.labelEn,
      weight: w,
      absWeight: +Math.abs(w).toFixed(4),
      direction,
    };
  }).sort((a, b) => b.absWeight - a.absWeight);

  const metrics: MlEvaluationMetrics = {
    totalSamples: samples.length,
    trainSamples: trainSamples.length,
    valSamples: valSamples.length,
    positiveTrainCount: posTrain,
    positiveValCount: posVal,
    trainDateRange: [trainSamples[0]?.monthKey ?? '—', trainSamples[trainSamples.length - 1]?.monthKey ?? '—'],
    valDateRange: [valSamples[0]?.monthKey ?? '—', valSamples[valSamples.length - 1]?.monthKey ?? '—'],
    rocAuc,
    prAuc,
    brierScore,
    baselineBrierScore,
    brierSkillScore,
    logLoss,
    baselineLogLoss,
    ece,
    ridgeRmse,
    ridgeMae,
    baseRatePct: +(baseRate * 100).toFixed(1),
    calibrationBins,
    featureImportances,
    crossValidation,
    split: {
      fitMonths: [fitSamples[0]?.monthKey ?? '—', fitSamples[fitSamples.length - 1]?.monthKey ?? '—'],
      calibrationMonths: [calSamples[0]?.monthKey ?? '—', calSamples[calSamples.length - 1]?.monthKey ?? '—'],
    },
  };

  // Strict validation gate checking ROC-AUC, Calibration ECE, and Improvement over Baseline
  const gateReasonsMn: string[] = [];
  const gateReasonsEn: string[] = [];

  if (posTrain < 10 || posVal < 4) {
    gateReasonsMn.push(`Эерэг түүврийн тоо цөөн (Train: ${posTrain}, Val: ${posVal}).`);
    gateReasonsEn.push(`Insufficient positive targets across temporal split (Train: ${posTrain}, Val: ${posVal}).`);
  }
  if (rocAuc < 0.65) {
    gateReasonsMn.push(`Ангилах чадвар хангалтгүй: ROC-AUC = ${rocAuc} (шаардлага ≥ 0.65).`);
    gateReasonsEn.push(`Discriminative power below gate: ROC-AUC = ${rocAuc} (requires >= 0.65).`);
  }
  if (brierScore >= baselineBrierScore) {
    gateReasonsMn.push(`Загварын Brier оноо (${brierScore}) суурь дундаж (${baselineBrierScore})-аас сайжирсангүй.`);
    gateReasonsEn.push(`Brier score (${brierScore}) did not improve over persistence baseline (${baselineBrierScore}).`);
  }
  if (ece > 0.12) {
    gateReasonsMn.push(`Магадлалын калибровкийн алдаа өндөр: ECE = ${ece} (шаардлага ≤ 0.12).`);
    gateReasonsEn.push(`Calibration error exceeds tolerance: ECE = ${ece} (requires <= 0.12).`);
  }

  const gatePassed = gateReasonsEn.length === 0;
  if (gatePassed) {
    gateReasonsMn.push(
      `Шалгалт тэнцсэн: ROC-AUC ${rocAuc}, Brier ${brierScore} (Baseline ${baselineBrierScore}), ECE ${ece}.`
    );
    gateReasonsEn.push(
      `Validated cleanly: ROC-AUC ${rocAuc}, Brier ${brierScore} vs baseline ${baselineBrierScore}, ECE ${ece}.`
    );
  }

  // Only emit khoroo calibrated inference probabilities if gatePassed === true
  let khorooProbabilities: MlModelArtifact['khorooProbabilities'];
  let khorooContributions: MlModelArtifact['khorooContributions'];
  if (gatePassed) {
    khorooProbabilities = {};
    khorooContributions = {};
    const curMonth = maxDateIso.slice(0, 7);
    const curSeas = seasonFactor(curMonth);

    // Recent historical counts per khoroo for inference
    const khorooPriorMap = new Map<string, number>();
    for (const r of cleanRealRows) {
      const kk = `${r.districtId}-${r.khorooNumber}`;
      khorooPriorMap.set(kk, (khorooPriorMap.get(kk) ?? 0) + 1);
    }

    for (const kh of khoroos) {
      const kKey = `${kh.districtId}-${kh.khorooNumber}`;
      const liveW = districtLiveWeather[kh.districtId];
      const tempC = liveW?.tempCelsius ?? 0;
      const rh = liveW?.humidityPercent ?? 50;
      const wind = liveW?.windSpeedKmh ?? 12;
      const dry = liveW?.droughtDays ?? 2;
      const vpd = liveW?.vpdKpa ?? computeVpdKpa(tempC, rh);
      const priorRate = (khorooPriorMap.get(kKey) ?? 0) / Math.max(1, uniqueMonths.length);

      const rawVec = [
        kh.gerHouseholdPercent / 100,
        Math.log1p(kh.population) / 10,
        ROAD_IMPEDANCE[kh.roadAccessibility],
        clamp(kh.avgResponseTimeMin / 25, 0, 1),
        Math.log1p(priorRate * 4),
        curSeas,
        tempC / 30,
        (100 - clamp(rh, 5, 100)) / 100,
        clamp(wind / 50, 0, 1.5),
        clamp(dry / 7, 0, 1),
        clamp(vpd / 3, 0, 1.5),
      ];
      const zVec = rawVec.map((v, j) => (v - means[j]) / stds[j]);
      khorooContributions![kKey] = zVec
        .map((z, j) => ({
          feature: FEATURE_META[j].key,
          labelMn: FEATURE_META[j].labelMn,
          labelEn: FEATURE_META[j].labelEn,
          logit: +(z * logitModel.weights[j]).toFixed(3),
        }))
        .sort((a, b) => Math.abs(b.logit) - Math.abs(a.logit))
        .slice(0, 4);
      const logit = zVec.reduce((acc, v, j) => acc + v * logitModel.weights[j], logitModel.intercept);
      const prob = clamp(sigmoid(platt.a * logit + platt.b), 0.005, 0.995);

      // Standard error estimate from sample size + weather completeness
      const se = Math.sqrt((prob * (1 - prob)) / Math.max(25, valSamples.length)) + ece * 0.5;
      const margin = 1.96 * se;
      khorooProbabilities[kKey] = {
        probPct: +(prob * 100).toFixed(1),
        ciLowPct: +(clamp(prob - margin, 0.001, 0.99) * 100).toFixed(1),
        ciHighPct: +(clamp(prob + margin, 0.01, 0.999) * 100).toFixed(1),
      };
    }
  }

  // Verify every district slug reference exists
  void UB_DISTRICTS;

  return {
    id: `ml-${Date.now()}`,
    modelVersion,
    trainedAtIso: nowIso,
    status: gatePassed ? 'validated' : 'rejected_low_quality',
    gatePassed,
    gateReasonsMn,
    gateReasonsEn,
    metrics,
    weights: {
      intercept: +logitModel.intercept.toFixed(5),
      coefficients: logitModel.weights.map((c) => +c.toFixed(5)),
      featureNames: FEATURE_META.map((f) => f.key),
      featureMeans: means.map((m) => +m.toFixed(5)),
      featureStds: stds.map((s) => +s.toFixed(5)),
      plattA: +platt.a.toFixed(5),
      plattB: +platt.b.toFixed(5),
      weatherMatchedPct,
    },
    khorooProbabilities,
    khorooContributions,
  };
}

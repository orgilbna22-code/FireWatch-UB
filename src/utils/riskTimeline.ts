/**
 * Risk replay over time for the map's time slider.
 *
 *  - "48 h" mode: REAL Open-Meteo hourly forecast per district → fire-weather
 *    index per hour → MODELLED khoroo score (same formula as the live score).
 *    A documented heating-hours term raises ger-heavy khoroos during stove
 *    loading hours in the heating season (MODELLED assumption, shown in UI).
 *  - "season" mode: MODELLED monthly profile (risk calendar) applied as a
 *    relative shift around the annual mean.
 */
import type { KhorooData, MonthRiskData } from '../types';
import type { HourlyWeatherPoint } from './hourlyForecast.ts';
import { clamp, computeKhorooDynamicRisk } from './riskEngine.ts';

/** UB heating season (Oct–Apr) and typical stove-loading hours. */
export const HEATING_MONTHS = new Set([10, 11, 12, 1, 2, 3, 4]);
export const STOVE_HOURS = new Set([5, 6, 7, 8, 18, 19, 20, 21, 22, 23]);
export const STOVE_HOUR_MAX_BOOST = 5;

export function heatingBoost(isoLocal: string, gerPercent: number): number {
  const month = Number(isoLocal.slice(5, 7));
  const hour = Number(isoLocal.slice(11, 13));
  if (!HEATING_MONTHS.has(month) || !STOVE_HOURS.has(hour)) return 0;
  return Math.round(STOVE_HOUR_MAX_BOOST * clamp(gerPercent / 100, 0, 1) * 10) / 10;
}

/** Number of forecast hours available for every district (the slider's range). */
export function commonHourCount(hourly: Record<string, HourlyWeatherPoint[]>): number {
  const lens = Object.values(hourly).map((h) => h.length);
  return lens.length ? Math.min(...lens) : 0;
}

export function scoresAtHour(
  baseKhoroos: KhorooData[],
  hourly: Record<string, HourlyWeatherPoint[]>,
  hourIndex: number
): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of baseKhoroos) {
    const h = hourly[k.districtId]?.[hourIndex];
    if (!h) {
      out.set(k.id, k.riskScore);
      continue;
    }
    const dyn = computeKhorooDynamicRisk(k, { fireWeatherIndex: h.fwi, spreadPotential: h.spread });
    out.set(k.id, Math.round(clamp(dyn.score + heatingBoost(h.time, k.gerHouseholdPercent), 8, 98)));
  }
  return out;
}

export function scoresForMonth(
  baseKhoroos: KhorooData[],
  calendar: MonthRiskData[],
  month: number
): Map<string, number> {
  const mean = calendar.reduce((s, m) => s + m.riskScore, 0) / Math.max(1, calendar.length);
  const m = calendar.find((c) => c.month === month);
  const shift = m ? (m.riskScore - mean) * 0.4 : 0;
  const out = new Map<string, number>();
  for (const k of baseKhoroos) {
    // Ger-heavy areas swing more with the heating season than apartment blocks.
    const sensitivity = 0.6 + 0.8 * clamp(k.gerHouseholdPercent / 100, 0, 1);
    out.set(k.id, Math.round(clamp(k.riskScore + shift * sensitivity, 8, 98)));
  }
  return out;
}

/** Population-weighted city mean for a score map (for the slider's mini chart). */
export function cityMean(baseKhoroos: KhorooData[], scores: Map<string, number>): number {
  let s = 0;
  let w = 0;
  for (const k of baseKhoroos) {
    const v = scores.get(k.id);
    if (v === undefined) continue;
    s += v * k.population;
    w += k.population;
  }
  return w > 0 ? Math.round(s / w) : 0;
}

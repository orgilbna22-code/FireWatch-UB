import { computeFireWeatherBreakdown } from './riskEngine.ts';

/** Open-Meteo hourly variables requested for the 48 h risk replay. */
export const HOURLY_PARAMS =
  'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation';

/** Query-string fragment appended to the multi-point forecast request. */
export const HOURLY_QUERY = `&hourly=${HOURLY_PARAMS}&forecast_hours=48&past_hours=0`;

export interface HourlyWeatherPoint {
  /** Local UB time, ISO without zone (Open-Meteo `timezone=Asia/Ulaanbaatar`). */
  time: string;
  tempC: number;
  rhPct: number;
  windKmh: number;
  windDirDeg: number;
  gustKmh: number;
  precipMm: number;
  /** Composite fire-weather index computed with the same formula as the live snapshot. */
  fwi: number;
  spread: number;
}

export interface OpenMeteoHourlyBlock {
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_direction_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    precipitation?: Array<number | null>;
  };
}

const num = (v: number | null | undefined, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * Parses an Open-Meteo hourly block into fire-weather points. Rows with a
 * missing temperature or humidity are dropped (never back-filled) so the time
 * slider can only show hours that the provider actually forecast.
 */
export function parseHourlyBlock(
  block: OpenMeteoHourlyBlock | undefined,
  droughtDays: number,
  maxHours = 48
): HourlyWeatherPoint[] {
  const h = block?.hourly;
  if (!h?.time?.length) return [];
  const out: HourlyWeatherPoint[] = [];
  for (let i = 0; i < h.time.length && out.length < maxHours; i++) {
    const t = h.temperature_2m?.[i];
    const rh = h.relative_humidity_2m?.[i];
    if (typeof t !== 'number' || typeof rh !== 'number') continue;
    const wind = num(h.wind_speed_10m?.[i], 0);
    const gust = num(h.wind_gusts_10m?.[i], wind * 1.4);
    const precip = num(h.precipitation?.[i], 0);
    const b = computeFireWeatherBreakdown({
      tempCelsius: t,
      humidityPercent: rh,
      windSpeedKmh: wind,
      gustKmh: gust,
      precipitationMm: precip,
      droughtDays,
    });
    out.push({
      time: h.time[i],
      tempC: Math.round(t * 10) / 10,
      rhPct: Math.round(rh),
      windKmh: Math.round(wind * 10) / 10,
      windDirDeg: Math.round(num(h.wind_direction_10m?.[i], 0)),
      gustKmh: Math.round(gust),
      precipMm: Math.round(precip * 10) / 10,
      fwi: b.fireWeatherIndex,
      spread: b.spreadPotential,
    });
  }
  return out;
}

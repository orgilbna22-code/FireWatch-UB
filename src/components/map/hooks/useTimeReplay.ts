import { useMemo, useState } from 'react';
import { UB_KHOROOS, MONTH_RISK_CALENDAR } from '../../../data/ubGeoData';
import type { HourlyWeatherPoint } from '../../../utils/hourlyForecast';
import { cityMean, commonHourCount, scoresAtHour, scoresForMonth } from '../../../utils/riskTimeline';
import { getUbMonthIndex } from '../../../utils/ubTime';
import type { TimeMode } from '../controls/TimeSlider';

export function useTimeReplay(hourly: Record<string, HourlyWeatherPoint[]>) {
  const [mode, setMode] = useState<TimeMode>('now');
  const [hourIdx, setHourIdx] = useState(0);
  const [month, setMonth] = useState(() => getUbMonthIndex() + 1);
  const [playing, setPlaying] = useState(false);

  const hourCount = commonHourCount(hourly);
  const firstDistrict = Object.keys(hourly)[0];
  const hourLabels = useMemo(
    () =>
      firstDistrict
        ? hourly[firstDistrict].slice(0, hourCount).map((h) => `${h.time.slice(5, 7)}/${h.time.slice(8, 10)} ${h.time.slice(11, 16)}`)
        : [],
    [hourly, firstDistrict, hourCount]
  );

  const hourSeries = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < hourCount; i++) out.push(cityMean(UB_KHOROOS, scoresAtHour(UB_KHOROOS, hourly, i)));
    return out;
  }, [hourly, hourCount]);

  const seasonSeries = useMemo(() => {
    const out: number[] = [];
    for (let m = 1; m <= 12; m++) out.push(cityMean(UB_KHOROOS, scoresForMonth(UB_KHOROOS, MONTH_RISK_CALENDAR, m)));
    return out;
  }, []);

  const safeHour = Math.min(hourIdx, Math.max(0, hourCount - 1));

  const scoreOverride = useMemo(() => {
    if (mode === 'hours' && hourCount > 0) return scoresAtHour(UB_KHOROOS, hourly, safeHour);
    if (mode === 'season') return scoresForMonth(UB_KHOROOS, MONTH_RISK_CALENDAR, month);
    return undefined;
  }, [mode, hourly, safeHour, hourCount, month]);

  const hourAt = useMemo(() => {
    if (mode !== 'hours' || hourCount === 0) return undefined;
    const o: Record<string, HourlyWeatherPoint | undefined> = {};
    for (const [d, list] of Object.entries(hourly)) o[d] = list[safeHour];
    return o;
  }, [mode, hourly, safeHour, hourCount]);

  return {
    mode,
    setMode,
    value: mode === 'season' ? month : safeHour,
    setValue: (v: number) => (mode === 'season' ? setMonth(v) : setHourIdx(v)),
    hourLabels,
    series: mode === 'season' ? seasonSeries : hourSeries,
    playing,
    setPlaying,
    scoreOverride,
    hourAt,
  };
}

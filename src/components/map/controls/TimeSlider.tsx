import React, { useEffect, useRef } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { BADGE_STYLE, RISK_COLORS } from '../mapTheme';
import { riskLevelFromScore } from '../../../utils/riskEngine';

export type TimeMode = 'now' | 'hours' | 'season';

const MONTHS_MN = ['1-р сар', '2-р сар', '3-р сар', '4-р сар', '5-р сар', '6-р сар', '7-р сар', '8-р сар', '9-р сар', '10-р сар', '11-р сар', '12-р сар'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Props {
  isMn: boolean;
  mode: TimeMode;
  onMode: (m: TimeMode) => void;
  /** hours mode: index into forecast; season mode: month 1–12 */
  value: number;
  onValue: (v: number) => void;
  hourLabels: string[];
  /** City mean per step for the sparkline (length = steps). */
  series: number[];
  playing: boolean;
  onPlaying: (p: boolean) => void;
  onClose: () => void;
}

export const TimeSlider: React.FC<Props> = ({ isMn, mode, onMode, value, onValue, hourLabels, series, playing, onPlaying, onClose }) => {
  const steps = mode === 'hours' ? hourLabels.length : 12;
  const min = mode === 'hours' ? 0 : 1;
  const max = mode === 'hours' ? Math.max(0, steps - 1) : 12;
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!playing || mode === 'now') return;
    timer.current = window.setInterval(() => {
      onValue(value >= max ? min : value + 1);
    }, mode === 'hours' ? 420 : 900);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [playing, mode, value, max, min, onValue]);

  const label =
    mode === 'hours'
      ? hourLabels[value] ?? '—'
      : mode === 'season'
      ? (isMn ? MONTHS_MN : MONTHS_EN)[value - 1]
      : isMn
      ? 'Одоо'
      : 'Now';
  const current = series[mode === 'hours' ? value : value - 1];
  const badge = BADGE_STYLE[mode === 'hours' ? 'MODELLED' : 'MODELLED'];
  const peak = series.length ? Math.max(...series) : 0;
  const peakIdx = series.indexOf(peak);
  const lo = series.length ? Math.min(...series) : 0;

  return (
    <section className="fw-panel fw-panel-solid px-3 py-2.5 w-full fw-sheet-in" aria-label={isMn ? 'Цагийн дагуух эрсдэл' : 'Risk over time'}>
      <div className="flex items-center gap-2 flex-wrap">
        <div role="radiogroup" aria-label={isMn ? 'Хугацааны горим' : 'Time mode'} className="flex p-0.5 rounded-[10px] bg-[var(--fw-surface-2)]">
          {(
            [
              ['now', isMn ? 'Одоо' : 'Now'],
              ['hours', isMn ? '48 цаг' : '48 h'],
              ['season', isMn ? 'Улирал' : 'Season'],
            ] as Array<[TimeMode, string]>
          ).map(([m, t]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              data-active={mode === m}
              onClick={() => {
                onPlaying(false);
                onMode(m);
              }}
              className="fw-btn !min-h-8 !px-2.5 text-xs"
            >
              {t}
            </button>
          ))}
        </div>
        {mode !== 'now' && (
          <button
            type="button"
            className="fw-btn fw-btn--primary !min-h-8 !px-2.5"
            onClick={() => onPlaying(!playing)}
            aria-label={playing ? (isMn ? 'Зогсоох' : 'Pause') : isMn ? 'Тоглуулах' : 'Play'}
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
        )}
        <span className="fw-num text-sm font-bold fw-text ml-1" aria-live="polite">
          {label}
        </span>
        {current !== undefined && mode !== 'now' && (
          <span className="fw-num text-xs font-bold px-1.5 py-0.5 rounded-md text-white" style={{ background: RISK_COLORS[riskLevelFromScore(current)] }}>
            {isMn ? 'Хот' : 'City'} {current}
          </span>
        )}
        <span className={`${badge.cls} ml-auto`}>{isMn ? badge.mn : badge.en}</span>
        <button type="button" className="fw-btn fw-icon-btn !w-8 !h-8 !min-h-8" onClick={onClose} aria-label={isMn ? 'Хаах' : 'Close'}>
          <X className="w-4 h-4" />
        </button>
      </div>

      {mode !== 'now' && (
        <>
          {series.length > 1 && (
            <svg viewBox={`0 0 ${series.length - 1} 20`} preserveAspectRatio="none" className="w-full h-8 mt-1" aria-hidden="true">
              <polyline
                fill="none"
                stroke="var(--fw-accent)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                points={series.map((v, i) => `${i},${20 - ((v - lo) / Math.max(1, peak - lo)) * 18 - 1}`).join(' ')}
              />
              <line
                x1={mode === 'hours' ? value : value - 1}
                x2={mode === 'hours' ? value : value - 1}
                y1="0"
                y2="20"
                stroke="var(--fw-text)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
          <input
            type="range"
            className="fw-range"
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(e) => {
              onPlaying(false);
              onValue(Number(e.target.value));
            }}
            aria-label={isMn ? 'Хугацаа сонгох' : 'Select time'}
            aria-valuetext={label}
          />
          <p className="text-[11px] fw-muted leading-snug">
            {mode === 'hours'
              ? isMn
                ? `Open-Meteo-гийн 48 цагийн БОДИТ урьдчилсан мэдээ → ЗАГВАРЫН эрсдэл. Халаалтын улиралд зуух галлах цагт (05–08, 18–23) гэр хороолол +5 хүртэл. Оргил: ${hourLabels[peakIdx] ?? '—'}.`
                : `REAL Open-Meteo 48 h forecast → MODELLED risk. In heating season, ger areas get up to +5 during stove hours (05–08, 18–23). Peak: ${hourLabels[peakIdx] ?? '—'}.`
              : isMn
              ? 'Сарын улирлын ЗАГВАР (эрсдэлийн хуанли). Гэр хороолол халаалтын улиралд илүү хэлбэлздэг.'
              : 'MODELLED monthly profile (risk calendar). Ger areas swing more with the heating season.'}
          </p>
        </>
      )}
      {mode === 'hours' && hourLabels.length === 0 && (
        <p className="text-xs fw-muted mt-1">
          {isMn ? 'Цагийн урьдчилсан мэдээ одоогоор алга (Open-Meteo холбогдоогүй).' : 'Hourly forecast unavailable (Open-Meteo not reachable).'}
        </p>
      )}
    </section>
  );
};

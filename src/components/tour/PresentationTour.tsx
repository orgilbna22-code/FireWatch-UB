import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Phone, Play, SkipForward } from 'lucide-react';
import { TOUR_STEPS, type TourStat } from './tourSteps';
import { useCountUp } from '../../hooks/useCountUp';
import { BADGE_STYLE } from '../map/mapTheme';
import { FlameMark } from '../brand/FlameMark';
import { useFireRiskState } from '../../hooks/useFireRiskState';

interface Props {
  isMn: boolean;
  step: number;
  onStep: (i: number) => void;
  onExit: () => void;
}

const StatCount: React.FC<{ s: TourStat; isMn: boolean; delay: number }> = ({ s: raw, isMn, delay }) => {
  const fire = useFireRiskState();
  const s = raw.live === 'realIncidents' ? { ...raw, n: fire.mlStatus.realIncidentCount } : raw;
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setGo(true), delay);
    return () => window.clearTimeout(t);
  }, [delay]);
  const v = useCountUp(s.n, 1300, go);
  const text = s.n > 0 && s.n < 1 ? v.toFixed(2) : Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');
  const b = BADGE_STYLE[s.badge];
  return (
    <div className="fw-tour-stat fw-rise" style={{ animationDelay: `${delay}ms` }}>
      <div className="fw-hero-num !text-[clamp(2.6rem,6vw,4.6rem)] text-white">
        {text}
        {s.suffix}
      </div>
      <div className="mt-1 text-white/85 text-sm sm:text-base">{isMn ? s.mn : s.en}</div>
      <span className={`${b.cls} mt-2`}>{isMn ? b.mn : b.en}</span>
    </div>
  );
};

/**
 * Guided ~2-minute presentation. `slide` steps are full-screen cinematic cards
 * (opaque gradient — no backdrop blur over the WebGL map); `map` steps caption
 * the live map while it performs the step's action. Auto-advances, pausable
 * (WCAG 2.2.2), keyboard: ← → Space Esc. Motion = transform/opacity only.
 */
export const PresentationTour: React.FC<Props> = ({ isMn, step, onStep, onExit }) => {
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const last = useRef(performance.now());
  const s = TOUR_STEPS[step];

  useEffect(() => {
    setElapsed(0);
    last.current = performance.now();
  }, [step]);

  useEffect(() => {
    if (paused) return;
    last.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      // Cap each tick: when the main thread is blocked (e.g. the map's WebGL start-up behind
      // a slide on a slow device) the frozen seconds must not count as reading time,
      // otherwise the slide is skipped before anyone saw it.
      const dt = Math.min(now - last.current, 400);
      setElapsed((e) => e + dt);
      last.current = now;
    }, 200);
    return () => window.clearInterval(id);
  }, [paused, step]);

  useEffect(() => {
    if (elapsed < s.ms) return;
    if (step < TOUR_STEPS.length - 1) onStep(step + 1);
    else onExit();
  }, [elapsed, s.ms, step, onStep, onExit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') onStep(Math.min(TOUR_STEPS.length - 1, step + 1));
      else if (e.key === 'ArrowLeft') onStep(Math.max(0, step - 1));
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onStep, onExit]);

  const pct = Math.min(1, elapsed / s.ms);
  const slide = s.kind === 'slide';

  const controls = (
    <div className="flex items-center gap-2">
      <button type="button" className="fw-tour-btn" onClick={() => onStep(Math.max(0, step - 1))} disabled={step === 0} aria-label={isMn ? 'Өмнөх' : 'Previous'}>
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button type="button" className="fw-tour-btn" onClick={() => setPaused((p) => !p)} aria-label={paused ? (isMn ? 'Үргэлжлүүлэх' : 'Resume') : isMn ? 'Түр зогсоох' : 'Pause'}>
        {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
      </button>
      <button type="button" className="fw-tour-btn" onClick={() => onStep(Math.min(TOUR_STEPS.length - 1, step + 1))} disabled={step === TOUR_STEPS.length - 1} aria-label={isMn ? 'Дараах' : 'Next'}>
        <ChevronRight className="w-4 h-4" />
      </button>
      <div className="flex-1 flex gap-1 mx-1" aria-hidden="true">
        {TOUR_STEPS.map((_, i) => (
          <span key={i} className="h-1 flex-1 rounded-full bg-white/20 overflow-hidden">
            <span
              className="block h-full bg-[var(--fw-ember)] origin-left"
              style={{ transform: `scaleX(${i < step ? 1 : i === step ? pct : 0})`, transition: 'transform 200ms linear' }}
            />
          </span>
        ))}
      </div>
      <span className="fw-num text-xs text-white/80 w-9 text-right">
        {step + 1}/{TOUR_STEPS.length}
      </span>
      <button type="button" className="fw-tour-btn !w-auto !px-3 gap-1.5 text-xs font-semibold" onClick={onExit}>
        <SkipForward className="w-4 h-4" aria-hidden="true" />
        {isMn ? 'Алгасах' : 'Skip'}
      </button>
    </div>
  );

  return (
    <div role="region" aria-label={isMn ? 'Танилцуулга' : 'Presentation'} aria-roledescription={isMn ? 'слайд' : 'slide'}>
      {slide && (
        <div className="fw-tour-slide" key={`slide-${step}`}>
          <div className="fw-tour-slide-inner">
            <div className="flex items-center gap-3 fw-rise">
              <FlameMark size={52} />
              <span className="fw-eyebrow !text-white/80">{isMn ? s.eyebrowMn : s.eyebrowEn}</span>
            </div>
            <h2 className="fw-giant text-white mt-6 fw-rise" style={{ animationDelay: '80ms' }} aria-live="polite">
              {isMn ? s.titleMn : s.titleEn}
            </h2>
            <p className="text-lg sm:text-2xl text-white/85 mt-5 max-w-3xl leading-relaxed fw-rise" style={{ animationDelay: '160ms' }}>
              {isMn ? s.bodyMn : s.bodyEn}
            </p>
            {s.stats && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-10 mt-10">
                {s.stats.map((st, i) => (
                  <StatCount key={i} s={st} isMn={isMn} delay={300 + i * 180} />
                ))}
              </div>
            )}
            {s.columns && (
              <div className="grid sm:grid-cols-2 gap-4 mt-10">
                {s.columns.map((c, i) => (
                  <div key={i} className="fw-tour-col fw-rise" style={{ animationDelay: `${260 + i * 160}ms` }}>
                    <h3 className="fw-display text-white">{isMn ? c.titleMn : c.titleEn}</h3>
                    <ul className="mt-3 space-y-2">
                      {(isMn ? c.itemsMn : c.itemsEn).map((it) => (
                        <li key={it} className="flex gap-2 text-white/90 text-base sm:text-lg">
                          <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[var(--fw-ember)] shrink-0" aria-hidden="true" />
                          {it}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {s.emergency && (
              <div className="flex flex-wrap gap-4 mt-10 fw-rise" style={{ animationDelay: '260ms' }}>
                {[
                  ['101', isMn ? 'Гал' : 'Fire'],
                  ['105', isMn ? 'Яаралтай тусламж' : 'Emergency'],
                ].map(([n, l]) => (
                  <a key={n} href={`tel:${n}`} className="fw-tour-emergency">
                    <Phone className="w-6 h-6" aria-hidden="true" />
                    <span className="fw-hero-num !text-6xl sm:!text-7xl">{n}</span>
                    <span className="text-white/90 text-base">{l}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
          <div className="fw-tour-bar">{controls}</div>
        </div>
      )}
      {!slide && (
        <div className="fixed z-[1400] left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 w-[min(94vw,760px)]">
          <div className="fw-tour-caption fw-sheet-in" key={`cap-${step}`}>
            <h2 className="text-lg sm:text-xl font-bold text-white leading-snug" aria-live="polite">
              {isMn ? s.titleMn : s.titleEn}
            </h2>
            <p className="text-sm sm:text-[15px] text-white/85 leading-relaxed mt-1">{isMn ? s.bodyMn : s.bodyEn}</p>
            <div className="mt-3">{controls}</div>
          </div>
        </div>
      )}
    </div>
  );
};

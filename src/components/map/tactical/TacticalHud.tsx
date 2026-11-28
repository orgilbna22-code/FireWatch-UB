import React, { useState } from 'react';
import { AlertTriangle, Camera, ChevronDown, Gauge, Pause, Play, RotateCcw, Route, Orbit, X } from 'lucide-react';
import type { TacticalState, CameraPreset } from './useTacticalScenario';
import { compassEn, compassMn } from '../../../hooks/liveWeather';
import { etaRange, responseConditions } from '../../../utils/response';
import { haversineKm } from '../../../utils/geo';
import { BADGE_STYLE } from '../mapTheme';

interface Props {
  isMn: boolean;
  title: string;
  state: TacticalState;
  wind: { speedKmh: number; fromDeg: number; live: boolean };
  speed: number;
  onSpeed: (s: number) => void;
  onPlay: () => void;
  onPause: () => void;
  onReset: () => void;
  onCamera: (p: CameraPreset) => void;
  onOrbit: () => void;
  onExit: () => void;
  reducedMotion: boolean;
}

export const TacticalHud: React.FC<Props> = ({
  isMn,
  title,
  state,
  wind,
  speed,
  onSpeed,
  onPlay,
  onPause,
  onReset,
  onCamera,
  onOrbit,
  onExit,
  reducedMotion,
}) => {
  const [showAssumptions, setShowAssumptions] = useState(false);
  const snap = state.snapshot;
  const running = state.phase === 'running';
  const minutes = snap?.tick ?? 0;

  return (
    <section
      className="fw-panel fw-panel-solid w-[min(94vw,360px)] p-3 space-y-3 fw-slide-in"
      aria-label={isMn ? '3D тактикийн сценари' : '3D tactical scenario'}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="fw-badge fw-badge--sim">{isMn ? 'СИМУЛЯЦ' : 'SIMULATION'}</span>
            <span className="fw-badge fw-badge--real">{isMn ? 'БОДИТ БАРИЛГА' : 'REAL BUILDINGS'}</span>
          </div>
          <h2 className="text-base font-bold fw-text mt-1 truncate">{title}</h2>
        </div>
        <button type="button" onClick={onExit} className="fw-btn fw-icon-btn !w-9 !h-9 !min-h-9" aria-label={isMn ? 'Тактик горимоос гарах' : 'Exit tactical mode'}>
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="flex gap-2 text-[12px] leading-snug rounded-[10px] px-2.5 py-2 bg-[var(--fw-sim-bg)] text-[var(--fw-sim)]">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        {isMn
          ? 'Энэ бол сургалтын симуляц — бодит гал, бодит дуудлага биш. Гал гарвал 101 руу залга.'
          : 'Training simulation — not a real fire or live incident. In a real fire call 101.'}
      </p>

      {/* stats */}
      <dl className="grid grid-cols-4 gap-1.5 text-center" aria-live="polite">
        <div className="fw-card-2 py-1.5">
          <dt className="text-[10px] fw-muted">{isMn ? 'Хугацаа' : 'Time'}</dt>
          <dd className="fw-num text-sm font-bold fw-text">{minutes}′</dd>
        </div>
        <div className="fw-card-2 py-1.5">
          <dt className="text-[10px] fw-muted">{isMn ? 'Шатаж буй' : 'Burning'}</dt>
          <dd className="fw-num text-sm font-bold text-[#ff5a1f]">{snap?.burning ?? 0}</dd>
        </div>
        <div className="fw-card-2 py-1.5">
          <dt className="text-[10px] fw-muted">{isMn ? 'Шатсан' : 'Burnt'}</dt>
          <dd className="fw-num text-sm font-bold fw-text">{snap?.burnt ?? 0}</dd>
        </div>
        <div className="fw-card-2 py-1.5">
          <dt className="text-[10px] fw-muted">{isMn ? 'Фронт' : 'Front'}</dt>
          <dd className="fw-num text-sm font-bold fw-text">{snap?.frontM ?? 0}м</dd>
        </div>
      </dl>

      {/* controls */}
      <div className="flex items-center gap-1.5">
        {running ? (
          <button type="button" className="fw-btn fw-btn--primary flex-1" onClick={onPause}>
            <Pause className="w-4 h-4" aria-hidden="true" />
            {isMn ? 'Түр зогсоох' : 'Pause'}
          </button>
        ) : (
          <button
            type="button"
            className="fw-btn fw-btn--primary flex-1"
            onClick={onPlay}
            disabled={state.phase === 'loading' || state.phase === 'nodata' || state.phase === 'idle'}
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            {state.phase === 'loading' ? (isMn ? 'Барилга ачаалж…' : 'Loading buildings…') : isMn ? 'Симуляц эхлүүлэх' : 'Start simulation'}
          </button>
        )}
        <button type="button" className="fw-btn fw-btn--outline fw-icon-btn" onClick={onReset} aria-label={isMn ? 'Дахин эхлүүлэх' : 'Reset'}>
          <RotateCcw className="w-4 h-4" />
        </button>
        <label className="fw-btn fw-btn--outline !px-2 gap-1">
          <Gauge className="w-4 h-4" aria-hidden="true" />
          <span className="fw-sr-only">{isMn ? 'Хурд' : 'Speed'}</span>
          <select
            value={speed}
            onChange={(e) => onSpeed(Number(e.target.value))}
            className="bg-transparent text-xs font-bold fw-text outline-none"
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </label>
      </div>

      {state.phase === 'nodata' && (
        <p className="text-xs text-[var(--fw-demo)]">
          {isMn
            ? 'Энэ хэсэгт OSM барилгын өгөгдөл ачаалагдсангүй (эсвэл зураглал хангалтгүй). Өөр хороо сонгоно уу.'
            : 'No OSM building footprints loaded here (or mapping is sparse). Try another khoroo.'}
        </p>
      )}

      {/* route */}
      <div className="fw-card-2 p-2.5 text-xs">
        <div className="flex items-center gap-1.5 font-semibold fw-text text-sm">
          <Route className="w-4 h-4 text-[#38bdf8]" aria-hidden="true" />
          {isMn ? 'Ангиас ирэх зам' : 'Station route'}
        </div>
        {state.route ? (
          <>
            <p className="fw-text-2 mt-0.5 truncate">{isMn ? state.route.station.nameMn : state.route.station.nameEn}</p>
            {(() => {
              const r = state.route;
              const cond = responseConditions();
              const [lo, hi] = etaRange(r.distanceKm, cond);
              const straight = Math.round(haversineKm(r.line[0], r.line[r.line.length - 1]) * 10) / 10;
              return (
                <>
                  <div className="flex items-end justify-between gap-3 mt-1">
                    <span className="flex items-baseline gap-1">
                      <span className="fw-resp-km fw-num !text-[2.6rem]">{r.distanceKm}</span>
                      <span className="fw-resp-unit">{isMn ? 'км' : 'km'}</span>
                    </span>
                    <span className="text-right">
                      <span className="fw-resp-eta fw-num !text-2xl">
                        {lo}–{hi}
                        <span className="text-xs font-bold ml-1">{isMn ? 'мин' : 'min'}</span>
                      </span>
                      <span className="block text-[10px] fw-muted">{isMn ? 'ирэх хугацаа (тооцоо)' : 'arrival (estimate)'}</span>
                    </span>
                  </div>
                  <p className="fw-num fw-text-2 mt-1 flex items-center gap-1.5 flex-wrap">
                    {r.method === 'osrm' ? (isMn ? 'Замаар' : 'By road') : isMn ? 'Замаар ≈' : 'Road ≈'} {r.distanceKm} {isMn ? 'км' : 'km'}
                    <span className={BADGE_STYLE[r.method === 'osrm' ? 'REAL' : 'EST'].cls}>
                      {isMn ? BADGE_STYLE[r.method === 'osrm' ? 'REAL' : 'EST'].mn : BADGE_STYLE[r.method === 'osrm' ? 'REAL' : 'EST'].en}
                    </span>
                    · {isMn ? 'шулуун' : 'straight'} {straight} {isMn ? 'км' : 'km'}
                    {cond.rush && <span className="fw-resp-chip fw-resp-chip--warm">{isMn ? 'оргил цаг' : 'rush hour'}</span>}
                    {cond.winter && <span className="fw-resp-chip fw-resp-chip--cool">{isMn ? 'өвлийн зам' : 'winter roads'}</span>}
                  </p>
                </>
              );
            })()}
            <p className="fw-muted mt-1 leading-snug">
              {state.route.method === 'osrm'
                ? isMn
                  ? 'Зай: OSRM, OSM замын сүлжээ. Хугацаа: ~28 км/ц (оргил цагт −30%, өвөл −15%) + 1–2 мин гарах. Дуудлага хуваарилалт биш — гал гарвал 101.'
                  : 'Distance: OSRM on the OSM road graph. Time: ~28 km/h (−30% rush, −15% winter) + 1–2 min turnout. Not dispatch — in a fire call 101.'
                : isMn
                ? 'Офлайн: шулуун зай × 1.35. Хугацаа ~28 км/ц-аар тооцсон. Гал гарвал 101.'
                : 'Offline: straight line × 1.35. Time at ~28 km/h. In a fire call 101.'}
            </p>
          </>
        ) : (
          <p className="fw-muted mt-0.5">{isMn ? 'Маршрут тооцоолж байна…' : 'Computing route…'}</p>
        )}
      </div>

      {/* camera */}
      <div className="flex items-center gap-1 flex-wrap" role="group" aria-label={isMn ? 'Камерын өнцөг' : 'Camera presets'}>
        <Camera className="w-4 h-4 fw-muted mr-0.5" aria-hidden="true" />
        <button type="button" className="fw-btn !min-h-8 !px-2 text-xs" onClick={() => onCamera('top')}>
          {isMn ? 'Дээрээс' : 'Top'}
        </button>
        <button type="button" className="fw-btn !min-h-8 !px-2 text-xs" onClick={() => onCamera('oblique')}>
          {isMn ? 'Ташуу' : 'Oblique'}
        </button>
        <button type="button" className="fw-btn !min-h-8 !px-2 text-xs" onClick={() => onCamera('street')}>
          {isMn ? 'Салхины дагуу' : 'Downwind'}
        </button>
        <button
          type="button"
          className="fw-btn !min-h-8 !px-2 text-xs"
          aria-pressed={state.orbiting}
          onClick={onOrbit}
          disabled={reducedMotion}
          title={reducedMotion ? (isMn ? 'Хөдөлгөөн багасгах тохиргоо идэвхтэй' : 'Reduced motion is on') : undefined}
        >
          <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
          {isMn ? 'Тойрох' : 'Orbit'}
        </button>
      </div>

      {/* assumptions */}
      <div>
        <button
          type="button"
          className="w-full flex items-center justify-between text-xs font-semibold fw-text-2"
          aria-expanded={showAssumptions}
          onClick={() => setShowAssumptions((v) => !v)}
        >
          {isMn ? 'Сценарийн таамаглалууд' : 'Scenario assumptions'}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAssumptions ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {showAssumptions && (
          <ul className="mt-1.5 space-y-1 text-[11.5px] fw-text-2 leading-snug list-disc pl-4">
            <li>
              {isMn ? 'Салхи' : 'Wind'}: {Math.round(wind.speedKmh)} {isMn ? 'км/ц' : 'km/h'}, {isMn ? compassMn(wind.fromDeg) : compassEn(wind.fromDeg)}{' '}
              {isMn ? 'зүгээс' : 'from'} — <b>{wind.live ? (isMn ? 'Open-Meteo бодит' : 'Open-Meteo live') : isMn ? 'офлайн утга' : 'offline value'}</b>
            </li>
            <li>{isMn ? 'Барилга: OSM-ийн бодит хэлбэр, өндөр (≈650 м радиус)' : 'Buildings: real OSM footprints & heights (≈650 m radius)'}</li>
            <li>{isMn ? '1 алхам = 1 минут; барилга ~14 мин шатна' : '1 step = 1 minute; a building burns ~14 min'}</li>
            <li>
              {isMn
                ? 'Гал дамжих магадлал: зай холдох тусам буурч, салхины доод талд өснө; жижиг (гэр, модон байшин) барилга илүү амархан, өндөр бетон барилга хэцүү шатна'
                : 'Ignition chance falls with distance, rises downwind; small ger/wooden plots ignite easily, tall concrete rarely'}
            </li>
            <li>{isMn ? 'Утаа: салхины дагуух конус (тархалтын загвар биш)' : 'Smoke: downwind cone (not a dispersion model)'}</li>
            <li>{isMn ? 'Гал унтраах ажиллагааг тооцоогүй — хамгийн муу хувилбар' : 'No suppression modelled — worst case'}</li>
          </ul>
        )}
      </div>
    </section>
  );
};

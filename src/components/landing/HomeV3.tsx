import React, { useMemo } from 'react';
import { ArrowRight, Box, Brain, Crosshair, Map as MapIcon, Phone, PlayCircle, ShieldCheck, Wind } from 'lucide-react';
import type { ActiveTab, Language } from '../../types';
import type { TourAction } from '../tour/tourSteps';
import { useFireRiskState } from '../../hooks/useFireRiskState';
import { compassEn, compassMn, useLiveWeather } from '../../hooks/liveWeather';
import { useCountUp } from '../../hooks/useCountUp';
import { safetyTipsFor } from '../../utils/riskExplain';
import { riskLevelFromScore } from '../../utils/riskEngine';
import { formatUbStamp, getUbDateIso } from '../../utils/ubTime';
import { BADGE_STYLE, RISK_ACTION_EN, RISK_ACTION_MN, RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN, type DataBadge } from '../map/mapTheme';
import { UB_DISTRICTS, UB_FIRE_STATIONS } from '../../data/ubGeoData';
import { FlameMark } from '../brand/FlameMark';
import { RiskScaleBar } from '../common/RiskScaleBar';
import { agoText, useMinutesAgo } from '../common/PWAStatus';
import { CitySpikes } from './CitySpikes';

interface Props {
  language: Language;
  onSelectTab: (t: ActiveTab) => void;
  onMapCommand: (a: TourAction | null) => void;
  onStartTour: () => void;
}

const Badge: React.FC<{ b: DataBadge; isMn: boolean }> = ({ b, isMn }) => (
  <span className={BADGE_STYLE[b].cls}>{isMn ? BADGE_STYLE[b].mn : BADGE_STYLE[b].en}</span>
);

const Count: React.FC<{ to: number; className?: string }> = ({ to, className }) => {
  const v = useCountUp(to, 1100);
  return <span className={className}>{Math.round(v).toLocaleString('en-US').replace(/,/g, ' ')}</span>;
};

/** Start page: giant-type hero with today's live risk + a bento overview. */
export const HomeV3: React.FC<Props> = ({ language, onSelectTab, onMapCommand, onStartTour }) => {
  const isMn = language === 'mn';
  const fire = useFireRiskState();
  const live = useLiveWeather();
  const city = fire.cityAverageRisk;
  const level = riskLevelFromScore(city);
  const top = useMemo(() => [...fire.khoroos].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5), [fire.khoroos]);
  const dName = useMemo(() => new Map(fire.districts.map((d) => [d.id, isMn ? d.nameMn : d.nameEn])), [fire.districts, isMn]);
  const tip = useMemo(() => {
    const tips = safetyTipsFor({ gerHouseholdPercent: 60, riskScore: city }, live.windSpeedKmh);
    const day = Number(getUbDateIso().slice(8, 10));
    return tips[day % tips.length];
  }, [city, live.windSpeedKmh]);
  const isLive = live.status === 'live';
  const ago = useMinutesAgo(live.fetchedAtMs);
  const today = getUbDateIso();
  const osmStations = UB_FIRE_STATIONS.filter((s) => s.locationSource === 'osm').length;

  return (
    <div className="max-w-[1440px] mx-auto w-full px-3 sm:px-6 pt-3 sm:pt-5 pb-10 space-y-4 fw-text">
      {/* ---------------- HERO ---------------- */}
      <section className="fw-bento fw-rise p-6 sm:p-10 lg:p-14 grid lg:grid-cols-[1.1fr_1fr] gap-8 lg:gap-10 items-center" aria-labelledby="hero-h">
        <div className="fw-mesh" aria-hidden="true" />
        <div className="relative space-y-6">
          <div className="flex items-center gap-2 flex-wrap text-sm">
            <FlameMark size={44} />
            <span className="fw-eyebrow !text-[var(--fw-text-2)]">
              {isMn ? `Улаанбаатар · ${today.slice(5, 7)}/${today.slice(8, 10)}` : `Ulaanbaatar · ${today.slice(5, 7)}/${today.slice(8, 10)}`}
            </span>
            {isLive ? (
              <span className="inline-flex items-center gap-1.5 fw-badge fw-badge--real">
                <span className="fw-live-dot !w-1.5 !h-1.5" aria-hidden="true" />
                LIVE
              </span>
            ) : (
              <Badge b="OFF" isMn={isMn} />
            )}
            {live.fetchedAtMs ? <span className={`fw-fresh ${ago != null && ago > 30 ? 'is-old' : ''}`}>{agoText(ago, isMn)}</span> : null}
          </div>
          <h1 id="hero-h" className="fw-giant">
            {isMn ? 'Галаас өмнө' : 'See the risk'}
            <br />
            <span className="fw-ember-text">{isMn ? 'эрсдэлийг хар.' : 'before the fire.'}</span>
          </h1>
          <p className="text-lg sm:text-xl fw-text-2 max-w-xl leading-relaxed">
            {isMn
              ? 'Улаанбаатарын 204 хорооны галын эрсдэлийг 320 мянган бодит барилга, шууд цаг агаараар тооцож — юу хийхийг тань зааж өгнө.'
              : 'Fire risk for all 204 khoroos of Ulaanbaatar, computed from 320k real buildings and live weather — and what you should do about it.'}
          </p>

          <div className="flex items-end gap-5 flex-wrap">
            <div>
              <p className="fw-eyebrow mb-1 flex items-center gap-1.5">
                {isMn ? 'Хотын эрсдэлийн индекс · өнөөдөр' : 'City risk index · today'} <Badge b="MODELLED" isMn={isMn} />
              </p>
              <p className="flex items-baseline gap-2">
                <span className="fw-hero-num" style={{ color: RISK_COLORS[level] }}>
                  {city}
                </span>
                <span className="fw-display fw-muted">/100</span>
              </p>
            </div>
            <div className="pb-3 space-y-1">
              <span className="inline-flex px-3 py-1 rounded-full text-sm font-bold text-white" style={{ background: RISK_COLORS[level] }}>
                {isMn ? RISK_LABEL_MN[level] : RISK_LABEL_EN[level]}
              </span>
              <p className="text-sm font-semibold fw-text">{isMn ? RISK_ACTION_MN[level] : RISK_ACTION_EN[level]}</p>
              <p className="text-sm fw-text-2 fw-num">
                {live.tempCelsius}° · {Math.round(live.windSpeedKmh)} {isMn ? 'км/ц' : 'km/h'} · RH {live.humidityPercent}%
              </p>
            </div>
          </div>

          <RiskScaleBar value={city} isMn={isMn} className="max-w-md" />

          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="fw-btn fw-btn--primary !min-h-12 !px-5 !rounded-full text-[15px]" onClick={() => onMapCommand(null)}>
              <MapIcon className="w-5 h-5" aria-hidden="true" />
              {isMn ? 'Газрын зураг нээх' : 'Open the map'}
            </button>
            <button type="button" className="fw-btn fw-btn--outline !min-h-12 !px-5 !rounded-full text-[15px]" onClick={() => onMapCommand({ type: 'locate' })}>
              <Crosshair className="w-5 h-5" aria-hidden="true" />
              {isMn ? 'Миний хороо' : 'My khoroo'}
            </button>
            <button type="button" className="fw-btn !min-h-12 !px-4 !rounded-full text-[15px]" onClick={onStartTour}>
              <PlayCircle className="w-5 h-5" aria-hidden="true" />
              {isMn ? '2 мин танилцуулга' : '2-min tour'}
            </button>
          </div>
        </div>
        <div className="relative">
          <CitySpikes
            khoroos={fire.khoroos}
            districts={fire.districts}
            isMn={isMn}
            onOpenDistrict={(districtId) => onMapCommand({ type: 'selectTop', districtId })}
          />
        </div>
      </section>

      {/* ---------------- BENTO ---------------- */}
      <section className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" aria-label={isMn ? 'Тойм' : 'Overview'}>
        {/* Top khoroos */}
        <article className="fw-bento p-6 sm:col-span-2 lg:row-span-2 fw-rise" style={{ animationDelay: '80ms' }}>
          <header className="flex items-center justify-between gap-2">
            <h2 className="fw-display !text-2xl">{isMn ? 'Өнөөдөр хамгийн эрсдэлтэй хороод' : 'Highest-risk khoroos today'}</h2>
            <Badge b="MODELLED" isMn={isMn} />
          </header>
          <ol className="mt-5 space-y-2.5">
            {top.map((k, i) => {
              const lv = riskLevelFromScore(k.riskScore);
              return (
                <li key={k.id}>
                  <button
                    type="button"
                    onClick={() => onMapCommand({ type: 'selectKhoroo', id: k.id })}
                    className="w-full flex items-center gap-3 p-2.5 rounded-2xl hover:bg-[var(--fw-surface-2)] transition-colors text-left"
                  >
                    <span className="fw-num w-7 text-lg font-bold fw-muted">{i + 1}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate">
                        {dName.get(k.districtId)} · {isMn ? `${k.khorooNumber}-р хороо` : `Khoroo ${k.khorooNumber}`}
                      </span>
                      <span className="block h-1.5 rounded-full bg-[var(--fw-surface-3)] mt-1.5 overflow-hidden" aria-hidden="true">
                        <span className="block h-full rounded-full" style={{ width: `${k.riskScore}%`, background: RISK_COLORS[lv] }} />
                      </span>
                    </span>
                    <span className="fw-num text-xl font-extrabold" style={{ color: RISK_COLORS[lv] }}>
                      {k.riskScore}
                    </span>
                    <ArrowRight className="w-4 h-4 fw-muted" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="text-xs fw-muted mt-4">
            {isMn ? 'Хороог товшвол газрын зураг дээр шалтгаан, хийх зүйлтэй нь нээгдэнэ.' : 'Tap a khoroo to open it on the map with reasons and actions.'}
          </p>
        </article>

        {/* Weather */}
        <article className="fw-bento p-6 fw-rise" style={{ animationDelay: '140ms' }}>
          <header className="flex items-center justify-between">
            <span className="fw-eyebrow flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              {isMn ? 'Цаг агаар' : 'Weather'}
            </span>
            <Badge b={isLive ? 'REAL' : 'OFF'} isMn={isMn} />
          </header>
          <p className="fw-hero-num !text-6xl mt-3">{live.tempCelsius}°</p>
          <p className="text-sm fw-text-2 mt-2 fw-num">
            {isMn ? 'Салхи' : 'Wind'} {Math.round(live.windSpeedKmh)} {isMn ? 'км/ц' : 'km/h'} {isMn ? compassMn(live.windDirectionDeg) : compassEn(live.windDirectionDeg)} · RH {live.humidityPercent}%
          </p>
          <p className="text-xs fw-muted mt-1 fw-num">Open-Meteo · {formatUbStamp(live.fetchedAtMs)}</p>
        </article>

        {/* Emergency */}
        <article className="fw-bento p-6 fw-rise !bg-[#c3123a] !text-white !border-transparent" style={{ animationDelay: '200ms' }}>
          <span className="fw-eyebrow !text-white/85">{isMn ? 'Гал гарвал шууд' : 'In a fire, call'}</span>
          <div className="mt-3 flex gap-2">
            <a href="tel:101" className="flex-1 rounded-2xl bg-white/15 hover:bg-white/25 transition-colors px-3 py-3 text-center">
              <Phone className="w-5 h-5 mx-auto" aria-hidden="true" />
              <span className="block fw-num text-3xl font-extrabold mt-1">101</span>
              <span className="block text-xs text-white/85">{isMn ? 'Гал' : 'Fire'}</span>
            </a>
            <a href="tel:105" className="flex-1 rounded-2xl bg-white/15 hover:bg-white/25 transition-colors px-3 py-3 text-center">
              <Phone className="w-5 h-5 mx-auto" aria-hidden="true" />
              <span className="block fw-num text-3xl font-extrabold mt-1">105</span>
              <span className="block text-xs text-white/85">{isMn ? 'Яаралтай' : 'Emergency'}</span>
            </a>
          </div>
          <p className="text-xs text-white/85 mt-3">{isMn ? 'Энэ апп дуудлага хүлээж авахгүй.' : 'This app does not take emergency calls.'}</p>
        </article>

        {/* 3D teaser */}
        <article className="fw-bento p-6 sm:col-span-2 fw-rise !bg-[#0b1030] !text-white !border-white/10" style={{ animationDelay: '260ms' }}>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 max-w-xs">
              <span className="fw-badge" style={{ color: '#fbcfe8', background: 'rgba(236,72,153,0.22)' }}>{isMn ? 'СИМУЛЯЦ' : 'SIMULATION'}</span>
              <h2 className="fw-display !text-2xl">{isMn ? 'Гал хэрхэн тархах вэ? 3D-ээр хар.' : 'How would a fire spread? See it in 3D.'}</h2>
              <p className="text-sm text-white/80 leading-relaxed">
                {isMn
                  ? 'Бодит OSM барилгууд, бодит салхи, ангиас ирэх зам — сургалтын симуляц.'
                  : 'Real OSM buildings, real wind, route from the fire station — a training simulation.'}
              </p>
              <button
                type="button"
                className="fw-btn fw-btn--primary !rounded-full mt-1"
                onClick={() => onMapCommand({ type: 'tactical', districtId: 'bayanzurkh' })}
              >
                <Box className="w-4 h-4" aria-hidden="true" />
                {isMn ? '3D сценари нээх' : 'Open 3D scenario'}
              </button>
            </div>
            <div className="hidden sm:grid place-items-center w-[220px] h-[160px] shrink-0" aria-hidden="true" style={{ perspective: '600px' }}>
              <div className="fw-iso">
                {[
                  [0, 0, 10, ''], [44, 0, 18, ''], [88, 0, 8, 'is-burnt'], [132, 0, 12, ''],
                  [0, 44, 14, ''], [44, 44, 22, 'is-burn'], [88, 44, 16, 'is-burn'], [132, 44, 9, ''],
                  [0, 88, 9, ''], [44, 88, 12, ''], [88, 88, 20, 'is-burn'], [132, 88, 14, ''],
                ].map(([x, y, h, cls], i) => (
                  <i key={i} className={String(cls)} style={{ left: Number(x), top: Number(y), ['--h' as string]: `${h}px` }} />
                ))}
              </div>
            </div>
          </div>
        </article>

        {/* ML honesty */}
        <article className="fw-bento p-6 fw-rise" data-lift style={{ animationDelay: '320ms' }}>
          <span className="fw-eyebrow flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" aria-hidden="true" />
            {isMn ? 'Машин сургалт' : 'Machine learning'}
          </span>
          <p className="fw-display !text-xl mt-3">{isMn ? 'Магадлал түгжээтэй.' : 'Probabilities locked.'}</p>
          <p className="text-sm fw-text-2 mt-2 leading-relaxed">
            {isMn
              ? `Бодит дуудлагын өгөгдөл: ${fire.mlStatus.realIncidentCount}. Шалгалт давахаас өмнө % харуулахгүй — шударга байдал.`
              : `Real incident rows: ${fire.mlStatus.realIncidentCount}. No % until the model passes its gates — by design.`}
          </p>
          <button type="button" className="fw-btn !px-0 mt-2 text-[var(--fw-accent)]" onClick={() => onSelectTab('how')}>
            {isMn ? 'Яаж ажилладаг вэ' : 'How it works'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </article>

        {/* Tip */}
        <article className="fw-bento p-6 fw-rise" data-lift style={{ animationDelay: '380ms' }}>
          <span className="fw-eyebrow flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {isMn ? 'Өнөөдрийн зөвлөмж' : 'Tip of the day'}
          </span>
          <p className="text-lg font-semibold mt-3 leading-snug">{isMn ? tip.mn : tip.en}</p>
          <button type="button" className="fw-btn !px-0 mt-2 text-[var(--fw-accent)]" onClick={() => onSelectTab('safety')}>
            {isMn ? 'Бүх зөвлөмж' : 'All safety guides'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </article>

        {/* Data coverage */}
        <article className="fw-bento p-6 sm:col-span-2 fw-rise" style={{ animationDelay: '440ms' }}>
          <header className="flex items-center justify-between gap-2">
            <span className="fw-eyebrow">{isMn ? 'Бодит нээлттэй өгөгдөл' : 'Real open data'}</span>
            <Badge b="REAL" isMn={isMn} />
          </header>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
            {[
              [UB_DISTRICTS.length, isMn ? 'дүүргийн бодит хил' : 'real district borders'],
              [35175, isMn ? 'гэр (OSM)' : 'gers (OSM)'],
              [320444, isMn ? 'барилга (OSM)' : 'buildings (OSM)'],
              [osmStations, isMn ? 'гал командын анги' : 'fire stations'],
            ].map(([n, label]) => (
              <div key={String(label)}>
                <dt className="sr-only">{label}</dt>
                <dd>
                  <Count to={Number(n)} className="fw-display !text-3xl fw-num" />
                  <span className="block text-sm fw-muted mt-0.5">{label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </article>

        {/* Tour */}
        <article className="fw-bento p-6 sm:col-span-2 fw-rise" data-lift style={{ animationDelay: '500ms' }}>
          <div className="flex items-center gap-5">
            <FlameMark size={72} />
            <div className="flex-1">
              <h2 className="fw-display !text-2xl">{isMn ? 'Ангид үзүүлэх 2 минут' : '2 minutes for the classroom'}</h2>
              <p className="text-sm fw-text-2 mt-1">
                {isMn ? 'Асуудал → өгөгдөл → газрын зураг → 3D → ML → хэрэглээ. Автоматаар.' : 'Problem → data → map → 3D → ML → use. Fully guided.'}
              </p>
            </div>
            <button
              type="button"
              className="fw-btn fw-btn--primary !rounded-full !min-h-12"
              onClick={onStartTour}
              aria-label={isMn ? 'Эхлүүлэх — 2 минутын танилцуулга' : 'Start — 2-minute tour'}
            >
              <PlayCircle className="w-5 h-5" aria-hidden="true" />
              <span className="hidden sm:inline">{isMn ? 'Эхлүүлэх' : 'Start'}</span>
            </button>
          </div>
        </article>
      </section>
    </div>
  );
};

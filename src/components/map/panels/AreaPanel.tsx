import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Box, ChevronUp, Flame, Phone, Share2, Wind, X } from 'lucide-react';
import type { DistrictData, DistrictWeatherSnapshot, KhorooData, Language, ThreeAxisRiskProfile, ViewMode } from '../../../types';
import { BADGE_STYLE, RISK_ACTION_EN, RISK_ACTION_MN, RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN, type DataBadge } from '../mapTheme';
import { explainKhorooDrivers, safetyTipsFor } from '../../../utils/riskExplain';
import { riskLevelFromScore } from '../../../utils/riskEngine';
import { formatUbStamp } from '../../../utils/ubTime';
import { compassMn, compassEn } from '../../../hooks/liveWeather';
import type { HourlyWeatherPoint } from '../../../utils/hourlyForecast';
import { scoresAtHour } from '../../../utils/riskTimeline';
import { ResponseCard } from './ResponseCard';
import { RiskScaleBar } from '../../common/RiskScaleBar';
import type { ResponsePlan } from '../hooks/useResponsePlan';
import { renderShareCard, shareOrDownload } from '../../../utils/shareCard';
import { AiExplainCard } from './AiExplainCard';

interface Props {
  language: Language;
  viewMode: ViewMode;
  district: DistrictData;
  khoroo: KhorooData | null;
  baseKhoroo: KhorooData | null;
  districtKhoroos: KhorooData[];
  weather: DistrictWeatherSnapshot | null;
  weatherLive: boolean;
  hourly: HourlyWeatherPoint[];
  cityAverage: number;
  threeAxis: ThreeAxisRiskProfile | null;
  onSelectKhoroo: (k: KhorooData | null) => void;
  onClose: () => void;
  onOpenTactical: (k: KhorooData) => void;
  onNavigateToDetail?: (districtId: string) => void;
  response?: ResponsePlan | null;
  onFocusRoute?: () => void;
}

const Badge: React.FC<{ b: DataBadge; isMn: boolean }> = ({ b, isMn }) => (
  <span className={BADGE_STYLE[b].cls}>{isMn ? BADGE_STYLE[b].mn : BADGE_STYLE[b].en}</span>
);

const ScoreRing: React.FC<{ score: number; size?: number }> = ({ score, size = 76 }) => {
  const level = riskLevelFromScore(score);
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${score}/100`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fw-surface-3)" strokeWidth="7" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={RISK_COLORS[level]}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${(c * score) / 100} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dasharray 400ms var(--fw-ease)' }}
      />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="fw-num" fontSize={size * 0.3} fontWeight="800" fill="var(--fw-text)">
        {score}
      </text>
    </svg>
  );
};

export const AreaPanel: React.FC<Props> = ({
  language,
  viewMode,
  district,
  khoroo,
  baseKhoroo,
  districtKhoroos,
  weather,
  weatherLive,
  hourly,
  cityAverage,
  threeAxis,
  onSelectKhoroo,
  onClose,
  onOpenTactical,
  onNavigateToDetail,
  response,
  onFocusRoute,
}) => {
  const isMn = language === 'mn';
  const [expanded, setExpanded] = useState(false);
  const [sharing, setSharing] = useState<'idle' | 'busy' | 'done'>('idle');

  const score = khoroo ? khoroo.riskScore : district.riskScore;
  const level = riskLevelFromScore(score);
  const levelLabel = isMn ? RISK_LABEL_MN[level] : RISK_LABEL_EN[level];
  const delta = score - cityAverage;
  const title = khoroo
    ? isMn
      ? `${district.nameMn} · ${khoroo.khorooNumber}-р хороо`
      : `${district.nameEn} · Khoroo ${khoroo.khorooNumber}`
    : isMn
    ? `${district.nameMn} дүүрэг`
    : `${district.nameEn} District`;

  const drivers = useMemo(() => (khoroo ? explainKhorooDrivers(khoroo, weather).slice(0, 4) : []), [khoroo, weather]);
  const maxPts = Math.max(1, ...drivers.map((d) => Math.abs(d.points)));
  const tips = useMemo(
    () => safetyTipsFor(khoroo ?? { gerHouseholdPercent: district.gerHouseholdPercent, riskScore: district.riskScore }, weather?.windSpeedKmh),
    [khoroo, district, weather]
  );

  // Household checklist, remembered per area on this device only.
  const checkKey = `fw_check_${khoroo?.id ?? district.id}`;
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const skipWrite = React.useRef(true);
  useEffect(() => {
    skipWrite.current = true;
    try {
      setChecked(JSON.parse(window.localStorage.getItem(checkKey) ?? '{}') as Record<number, boolean>);
    } catch {
      setChecked({});
    }
  }, [checkKey]);
  useEffect(() => {
    // Do not write the previous area's ticks into a newly selected area.
    if (skipWrite.current) {
      skipWrite.current = false;
      return;
    }
    try {
      window.localStorage.setItem(checkKey, JSON.stringify(checked));
    } catch {
      /* storage unavailable */
    }
  }, [checkKey, checked]);
  const doneCount = tips.filter((_, i) => checked[i]).length;

  // Next-24 h trajectory for this khoroo from the REAL hourly forecast.
  const trajectory = useMemo(() => {
    if (!baseKhoroo || hourly.length === 0) return null;
    const n = Math.min(24, hourly.length);
    const vals: number[] = [];
    for (let i = 0; i < n; i++) vals.push(scoresAtHour([baseKhoroo], { [baseKhoroo.districtId]: hourly }, i).get(baseKhoroo.id) ?? baseKhoroo.riskScore);
    const peak = Math.max(...vals);
    const idx = vals.indexOf(peak);
    return { vals, peak, peakTime: hourly[idx]?.time.slice(11, 16) ?? '—', min: Math.min(...vals) };
  }, [baseKhoroo, hourly]);

  const onShare = async () => {
    setSharing('busy');
    try {
      const blob = await renderShareCard({
        title,
        subtitle: isMn ? 'Улаанбаатар · хорооны галын эрсдэл' : 'Ulaanbaatar · khoroo fire risk',
        score,
        level,
        levelLabel,
        drivers: drivers.slice(0, 3).map((d) => (isMn ? d.textMn : d.textEn)),
        weatherLine: weather
          ? `${isMn ? 'Цаг агаар' : 'Weather'}: ${weather.tempCelsius}°C · ${Math.round(weather.windSpeedKmh)} ${isMn ? 'км/ц' : 'km/h'} · RH ${weather.humidityPercent}%`
          : isMn
          ? 'Цаг агаар: мэдээлэл алга'
          : 'Weather: unavailable',
        tips: tips.map((t) => (isMn ? t.mn : t.en)),
        stamp: formatUbStamp(Date.now()),
        provenance: isMn ? 'Загварчилсан индекс (албан ёсны биш)' : 'Modelled index (not official)',
        isMn,
      });
      await shareOrDownload(blob, `firewatch-${khoroo?.id ?? district.id}.png`, title);
      setSharing('done');
      window.setTimeout(() => setSharing('idle'), 2500);
    } catch {
      setSharing('idle');
    }
  };

  const windText = weather
    ? `${Math.round(weather.windSpeedKmh)} ${isMn ? 'км/ц' : 'km/h'} ${isMn ? compassMn(weather.windDirectionDeg) : compassEn(weather.windDirectionDeg)}`
    : '—';

  return (
    <aside
      className={`fw-panel fw-panel-solid fixed lg:absolute z-[40] left-0 right-0 bottom-0 lg:left-auto lg:right-3 lg:top-3 lg:bottom-3 lg:w-[400px] rounded-b-none lg:rounded-[var(--fw-radius-lg)] flex flex-col fw-sheet-in ${
        expanded ? 'max-h-[86dvh]' : 'max-h-[44dvh]'
      } lg:max-h-none`}
      aria-label={title}
    >
      {/* mobile handle */}
      <button
        type="button"
        className="lg:hidden mx-auto mt-1.5 mb-0.5 w-12 h-5 grid place-items-center"
        onClick={() => setExpanded((e) => !e)}
        aria-label={expanded ? (isMn ? 'Самбарыг багасгах' : 'Collapse panel') : isMn ? 'Самбарыг томруулах' : 'Expand panel'}
        aria-expanded={expanded}
      >
        <span className="w-10 h-1.5 rounded-full bg-[var(--fw-border-strong)]" />
      </button>

      <header className="px-4 pt-2 lg:pt-4 pb-3 flex items-start gap-3 border-b border-[var(--fw-border)]">
        <ScoreRing score={score} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge b="MODELLED" isMn={isMn} />
            {khoroo && <span className="fw-badge fw-badge--off">{isMn ? 'ОЙРОЛЦОО ХИЛ' : 'APPROX. AREA'}</span>}
          </div>
          <h2 className="text-lg font-bold fw-text leading-tight mt-1 truncate">{title}</h2>
          <p className="text-sm mt-0.5">
            <span className="font-bold" style={{ color: RISK_COLORS[level] }}>
              {levelLabel}
            </span>
            <span className="fw-muted">
              {' · '}
              {isMn ? 'УБ дунджаас' : 'vs UB avg'} <span className="fw-num font-semibold fw-text-2">{delta > 0 ? `+${delta}` : delta}</span>
            </span>
          </p>
          <p className="text-sm font-semibold fw-text mt-0.5">{isMn ? RISK_ACTION_MN[level] : RISK_ACTION_EN[level]}</p>
          <RiskScaleBar value={score} isMn={isMn} compact className="mt-2" />
        </div>
        <button type="button" onClick={onClose} className="fw-btn fw-icon-btn !w-9 !h-9 !min-h-9 shrink-0" aria-label={isMn ? 'Хаах' : 'Close'}>
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="overflow-y-auto px-4 py-3 space-y-4 overscroll-contain">
        {/* quick actions */}
        <div className="grid grid-cols-3 gap-2">
          <a href="tel:101" className="fw-btn fw-btn--primary !min-h-11 flex-col !gap-0.5 text-xs">
            <Phone className="w-4 h-4" aria-hidden="true" />
            {isMn ? 'Гал 101' : 'Fire 101'}
          </a>
          {khoroo ? (
            <button type="button" className="fw-btn fw-btn--outline !min-h-11 flex-col !gap-0.5 text-xs" onClick={() => onOpenTactical(khoroo)}>
              <Box className="w-4 h-4" aria-hidden="true" />
              {isMn ? '3D сценари' : '3D scenario'}
            </button>
          ) : (
            <button type="button" className="fw-btn fw-btn--outline !min-h-11 flex-col !gap-0.5 text-xs" onClick={() => onNavigateToDetail?.(district.id)}>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              {isMn ? 'Дэлгэрэнгүй' : 'Details'}
            </button>
          )}
          <button type="button" className="fw-btn fw-btn--outline !min-h-11 flex-col !gap-0.5 text-xs" onClick={onShare} disabled={sharing === 'busy'}>
            <Share2 className="w-4 h-4" aria-hidden="true" />
            {sharing === 'done' ? (isMn ? 'Бэлэн!' : 'Saved!') : isMn ? 'Карт хуваалцах' : 'Share card'}
          </button>
        </div>

        {response && <ResponseCard plan={response} isMn={isMn} onFocus={() => onFocusRoute?.()} />}

        {/* why */}
        {khoroo && (
          <section aria-labelledby="why-h">
            <h3 id="why-h" className="fw-eyebrow mb-2">
              {isMn ? 'Яагаад ийм оноотой вэ?' : 'Why this score?'}
            </h3>
            <ol className="space-y-2.5">
              {drivers.map((d) => (
                <li key={d.key} className="text-sm fw-text-2 leading-snug">
                  <div className="flex items-center gap-2 mb-1">
                    <div className="h-1.5 flex-1 rounded-full bg-[var(--fw-surface-3)] overflow-hidden" aria-hidden="true">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(Math.abs(d.points) / maxPts) * 100}%`, background: d.points < 0 ? 'var(--fw-risk-low)' : RISK_COLORS[level] }}
                      />
                    </div>
                    <span className="fw-num text-xs font-bold fw-text w-12 text-right">
                      {d.points > 0 ? '+' : ''}
                      {d.points}
                    </span>
                    <Badge b={d.provenance} isMn={isMn} />
                  </div>
                  {isMn ? d.textMn : d.textEn}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* weather + trajectory */}
        <section className="fw-card-2 p-3" aria-labelledby="wx-h">
          <h3 id="wx-h" className="fw-eyebrow mb-1.5 flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5" aria-hidden="true" />
            {isMn ? 'Цаг агаар' : 'Weather'} <Badge b={weatherLive ? 'REAL' : 'OFF'} isMn={isMn} />
          </h3>
          {weather ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="fw-num text-lg font-bold fw-text">{weather.tempCelsius}°</div>
                <div className="text-[11px] fw-muted">{isMn ? 'Темп.' : 'Temp'}</div>
              </div>
              <div>
                <div className="fw-num text-lg font-bold fw-text">{weather.humidityPercent}%</div>
                <div className="text-[11px] fw-muted">{isMn ? 'Чийгшил' : 'Humidity'}</div>
              </div>
              <div>
                <div className="fw-num text-sm font-bold fw-text leading-7">{windText}</div>
                <div className="text-[11px] fw-muted">{isMn ? 'Салхи' : 'Wind'}</div>
              </div>
            </div>
          ) : (
            <p className="text-xs fw-muted">{isMn ? 'Цаг агаарын мэдээ одоогоор алга.' : 'Weather currently unavailable.'}</p>
          )}
          {trajectory && (
            <div className="mt-2">
              <svg viewBox={`0 0 ${trajectory.vals.length - 1} 20`} preserveAspectRatio="none" className="w-full h-9" aria-hidden="true">
                <polyline
                  fill="none"
                  stroke={RISK_COLORS[level]}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  points={trajectory.vals
                    .map((v, i) => `${i},${19 - ((v - trajectory.min) / Math.max(1, trajectory.peak - trajectory.min)) * 17}`)
                    .join(' ')}
                />
              </svg>
              <p className="text-xs fw-text-2">
                {isMn
                  ? `Ирэх 24 цагт хамгийн өндөр: ${trajectory.peakTime} цагт ${trajectory.peak} оноо.`
                  : `Next 24 h peak: ${trajectory.peak} at ${trajectory.peakTime}.`}{' '}
                <span className="fw-muted">{isMn ? '(урьдчилсан мэдээнд суурилсан загвар)' : '(forecast-driven model)'}</span>
              </p>
            </div>
          )}
          {weather && <p className="text-[11px] fw-muted mt-1 fw-num">Open-Meteo · {formatUbStamp(weather.fetchedAtMs)}</p>}
        </section>

        {/* advice */}
        <section aria-labelledby="tips-h">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 id="tips-h" className="fw-eyebrow flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              {isMn ? 'Одоо юу хийх вэ? · Шалгах хуудас' : 'What to do now · Checklist'}
            </h3>
            <span className="fw-num text-xs font-bold fw-text-2" aria-live="polite">
              {doneCount}/{tips.length}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--fw-surface-3)] overflow-hidden mb-2" aria-hidden="true">
            <div
              className="h-full rounded-full bg-[var(--fw-risk-low)] origin-left"
              style={{ transform: `scaleX(${tips.length ? doneCount / tips.length : 0})`, transition: 'transform 300ms var(--fw-ease-out)' }}
            />
          </div>
          <ul className="space-y-1">
            {tips.map((t, i) => {
              const done = Boolean(checked[i]);
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-pressed={done}
                    onClick={() => setChecked((c) => ({ ...c, [i]: !c[i] }))}
                    className="w-full min-h-11 flex items-start gap-2.5 text-left text-sm leading-snug px-2 py-2 rounded-xl hover:bg-[var(--fw-surface-2)] transition-colors"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border-2 grid place-items-center shrink-0 transition-colors ${
                        done ? 'bg-[var(--fw-risk-low)] border-[var(--fw-risk-low)] text-white' : 'border-[var(--fw-border-strong)]'
                      }`}
                      aria-hidden="true"
                    >
                      {done ? '✓' : ''}
                    </span>
                    <span className={done ? 'fw-muted line-through' : 'fw-text-2'}>{isMn ? t.mn : t.en}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {tips.length > 0 && doneCount === tips.length && (
            <p className="text-xs font-semibold text-[var(--fw-real)] mt-1.5">
              {isMn ? 'Бүгдийг шалгалаа — сайн байна!' : 'All done — well done!'}
            </p>
          )}
          <p className="text-[11px] fw-muted mt-2">
            {isMn
              ? 'Энэ апп галын дуудлага хүлээж авахгүй. Гал гарвал 101, бусад яаралтай тусламж 105.'
              : 'This app does not take fire reports. Call 101 for fire, 105 for other emergencies.'}
          </p>
        </section>

        {/* OSM facts */}
        {khoroo && khoroo.osmBuildingCount !== undefined && (
          <section className="text-xs fw-muted flex items-center gap-1.5 flex-wrap">
            <Badge b="REAL" isMn={isMn} />
            {isMn
              ? `Энэ бүсэд OSM-д ${khoroo.osmBuildingCount.toLocaleString()} барилга, үүнээс ${khoroo.osmGerCount?.toLocaleString()} гэр зурагдсан.`
              : `${khoroo.osmBuildingCount.toLocaleString()} buildings mapped in OSM here, ${khoroo.osmGerCount?.toLocaleString()} of them gers.`}
          </section>
        )}

        {/* district → list khoroos */}
        {!khoroo && (
          <section aria-labelledby="kh-h">
            <h3 id="kh-h" className="fw-eyebrow mb-1.5">
              {isMn ? 'Хамгийн эрсдэлтэй хороод' : 'Highest-risk khoroos'}
            </h3>
            <ul className="space-y-1">
              {districtKhoroos.slice(0, 8).map((k) => (
                <li key={k.id}>
                  <button
                    type="button"
                    onClick={() => onSelectKhoroo(k)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--fw-surface-2)] text-left"
                  >
                    <span className="fw-num w-7 text-xs fw-muted">#{k.khorooNumber}</span>
                    <span className="flex-1 text-sm fw-text truncate">{isMn ? k.nameMn : k.nameEn}</span>
                    <span className="fw-num text-xs font-bold px-1.5 py-0.5 rounded text-white" style={{ background: RISK_COLORS[k.riskLevel] }}>
                      {k.riskScore}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* professional 3-axis (fire command) */}
        {viewMode === 'pro' && threeAxis && (
          <section className="fw-card-2 p-3" aria-labelledby="axis-h">
            <h3 id="axis-h" className="fw-eyebrow mb-2">
              {isMn ? 'Мэргэжлийн 3 тэнхлэг' : 'Professional 3-axis view'}
            </h3>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div>
                <dt className="text-[11px] fw-muted">{isMn ? 'Магадлал' : 'Probability'}</dt>
                <dd className="fw-num text-sm font-bold fw-text">
                  {threeAxis.ignitionProbability.unlocked && threeAxis.ignitionProbability.probabilityPct !== null
                    ? `${threeAxis.ignitionProbability.probabilityPct}%`
                    : isMn
                    ? 'Түгжээтэй'
                    : 'Locked'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] fw-muted">{isMn ? 'Тархалт' : 'Spread'}</dt>
                <dd className="fw-num text-sm font-bold fw-text">{threeAxis.spreadHazard.index}/100</dd>
              </div>
              <div>
                <dt className="text-[11px] fw-muted">{isMn ? 'Хариу чадамж' : 'Response'}</dt>
                <dd className="fw-num text-sm font-bold fw-text">{threeAxis.responseCapability.readinessScore}/100</dd>
              </div>
            </dl>
            {!threeAxis.ignitionProbability.unlocked && (
              <p className="text-[11px] fw-muted mt-2">{isMn ? threeAxis.ignitionProbability.reasonMn : threeAxis.ignitionProbability.reasonEn}</p>
            )}
          </section>
        )}

        <AiExplainCard language={language} district={district} khoroo={khoroo} />

        {khoroo && (
          <button type="button" className="fw-btn w-full text-xs" onClick={() => onSelectKhoroo(null)}>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            {isMn ? `${district.nameMn} дүүргийн тойм руу` : `Back to ${district.nameEn} overview`}
          </button>
        )}
      </div>
    </aside>
  );
};

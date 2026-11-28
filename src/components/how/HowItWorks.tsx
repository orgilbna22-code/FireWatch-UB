import React from 'react';
import { ArrowRight, Map as MapIcon, PlayCircle } from 'lucide-react';
import type { ActiveTab, Language } from '../../types';
import { PipelineDiagram } from './PipelineDiagram';
import { MlLab } from './MlLab';
import { BADGE_STYLE, type DataBadge } from '../map/mapTheme';
import { OSM_FIRE_STATIONS, OSM_HOSPITALS, OSM_POIS_META } from '../../data/geo/index.ts';
import { UB_FIRE_STATIONS } from '../../data/ubGeoData';
import { KHOROO_SYNTHESIS_WEIGHTS } from '../../utils/riskEngine';
import { formatUbStamp } from '../../utils/ubTime';

interface Props {
  language: Language;
  onSelectTab: (t: ActiveTab) => void;
  onStartTour: () => void;
}

const B: React.FC<{ b: DataBadge; isMn: boolean }> = ({ b, isMn }) => (
  <span className={BADGE_STYLE[b].cls}>{isMn ? BADGE_STYLE[b].mn : BADGE_STYLE[b].en}</span>
);

export const HowItWorks: React.FC<Props> = ({ language, onSelectTab, onStartTour }) => {
  const isMn = language === 'mn';
  const osmVerified = UB_FIRE_STATIONS.filter((s) => s.locationSource === 'osm').length;
  const osmDate = formatUbStamp(OSM_POIS_META.fetchedAt);

  const sources: Array<{ name: string; what: string; badge: DataBadge; detail: string }> = [
    {
      name: 'OpenStreetMap (Nominatim)',
      what: isMn ? '9 дүүргийн хил' : '9 district borders',
      badge: 'REAL',
      detail: isMn ? `admin_level=6 · ODbL · ${osmDate}` : `admin_level=6 · ODbL · ${osmDate}`,
    },
    {
      name: 'OpenStreetMap (Overpass)',
      what: isMn ? '35 175 гэр / 320 444 барилга → нягтралын тор' : '35,175 gers / 320,444 buildings → density grid',
      badge: 'REAL',
      detail: isMn ? '~450 м нүд · OSM-ийн зураглал бүрэн биш байж болно' : '~450 m cells · OSM mapping may be incomplete',
    },
    {
      name: 'OpenStreetMap (Overpass)',
      what: isMn
        ? `Гал унтраах анги ${OSM_FIRE_STATIONS.length}, эмнэлэг ${OSM_HOSPITALS.length}`
        : `${OSM_FIRE_STATIONS.length} fire stations, ${OSM_HOSPITALS.length} hospitals`,
      badge: 'REAL',
      detail: isMn
        ? `${UB_FIRE_STATIONS.length} ангийн ${osmVerified} нь OSM байршилтай; машин/хүний тоо — жишээ`
        : `${osmVerified} of ${UB_FIRE_STATIONS.length} units OSM-located; fleet numbers are illustrative`,
    },
    {
      name: 'OpenStreetMap',
      what: isMn ? 'Гал усны цорго (гидрант)' : 'Fire hydrants',
      badge: 'OFF',
      detail: isMn ? 'УБ-д 0 бүртгэлтэй — нээлттэй өгөгдөл алга' : '0 mapped in UB — no open data',
    },
    {
      name: 'Open-Meteo',
      what: isMn ? 'Одоогийн + 48 цагийн цаг агаар, 9 цэг' : 'Current + 48 h weather at 9 points',
      badge: 'REAL',
      detail: isMn ? '10 мин кэш · дахин оролдлого · хуучирсан/алга төлөв' : '10-min cache · retries · stale/unavailable states',
    },
    {
      name: 'OpenFreeMap · Mapzen Terrarium',
      what: isMn ? 'Вектор зураг, 3D барилга, газрын өндөр' : 'Vector tiles, 3D buildings, terrain',
      badge: 'REAL',
      detail: isMn ? 'Түлхүүргүй, үнэгүй' : 'Keyless, free',
    },
    {
      name: 'OSRM',
      what: isMn ? 'Ангиас ирэх замын маршрут' : 'Station → incident route',
      badge: 'MODELLED',
      detail: isMn ? 'Суудлын машины хурд; офлайн үед шулуун зай' : 'Passenger-car speed; straight line when offline',
    },
    {
      name: isMn ? 'Хүн ам, гэрийн хувь (лавлах)' : 'Population, ger share (reference)',
      what: isMn ? 'Дүүргийн түвшинд' : 'District level',
      badge: 'DEMO',
      detail: isMn ? 'ҮСХ-ны API холбогдоогүй — лавлах утга' : 'NSO API not integrated — reference values',
    },
    {
      name: isMn ? 'Түүхэн дуудлага' : 'Historical calls',
      what: isMn ? '12 жишээ цэг' : '12 sample points',
      badge: 'DEMO',
      detail: isMn ? 'Бодит ОБЕГ өгөгдөл ирэхэд CSV-ээр солигдоно' : 'Replaced by NEMA CSV when available',
    },
  ];

  const W = KHOROO_SYNTHESIS_WEIGHTS;
  const weights = [
    [isMn ? 'Гэр хорооллын хувь' : 'Ger share', W.gerShare],
    [isMn ? 'Замын хүртээмж' : 'Road access', W.accessRisk],
    [isMn ? 'Гидрантын дутагдал (жишээ)' : 'Hydrant gap (demo)', W.hydrantGap],
    [isMn ? 'Ирэх хугацаа' : 'Response time', W.responseDelay],
    [isMn ? 'Хүн амын хэмжээ' : 'Population scale', W.popScale],
  ] as const;

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-12 fw-text">
      <header className="space-y-4">
        <p className="fw-eyebrow">{isMn ? 'Ил тод байдал · Сургалтын хэрэглэгдэхүүн' : 'Transparency · Teaching material'}</p>
        <h1 className="font-editorial text-3xl sm:text-5xl font-bold leading-tight">
          {isMn ? 'FIREWATCH яаж ажилладаг вэ?' : 'How does FIREWATCH work?'}
        </h1>
        <p className="text-base sm:text-lg fw-text-2 max-w-3xl leading-relaxed">
          {isMn
            ? 'Бодит нээлттэй өгөгдөл → ойлгомжтой шинж чанар → шалгагдсан загвар → газрын зураг → хүмүүс юу хийх. Тоо бүр БОДИТ, ЗАГВАР, ЖИШЭЭ гэсэн шошготой.'
            : 'Real open data → understandable features → a checked model → the map → what people should do. Every number carries a REAL, MODELLED or DEMO badge.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="fw-btn fw-btn--primary !min-h-11" onClick={onStartTour}>
            <PlayCircle className="w-4 h-4" aria-hidden="true" />
            {isMn ? '2 минутын танилцуулга эхлүүлэх' : 'Start the 2-minute tour'}
          </button>
          <button type="button" className="fw-btn fw-btn--outline !min-h-11" onClick={() => onSelectTab('map')}>
            <MapIcon className="w-4 h-4" aria-hidden="true" />
            {isMn ? 'Газрын зураг нээх' : 'Open the map'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <section aria-labelledby="pipe-h" className="space-y-4">
        <h2 id="pipe-h" className="text-xl font-bold">{isMn ? 'Өгөгдлөөс арга хэмжээ хүртэл' : 'From data to action'}</h2>
        <PipelineDiagram isMn={isMn} />
      </section>

      <section aria-labelledby="src-h" className="space-y-3">
        <h2 id="src-h" className="text-xl font-bold">{isMn ? 'Өгөгдлийн эх сурвалж ба шударга байдал' : 'Data sources & honesty'}</h2>
        <div className="fw-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs fw-muted">
                <th className="px-4 py-2">{isMn ? 'Эх сурвалж' : 'Source'}</th>
                <th className="px-4 py-2">{isMn ? 'Юу' : 'What'}</th>
                <th className="px-4 py-2">{isMn ? 'Төрөл' : 'Type'}</th>
                <th className="px-4 py-2">{isMn ? 'Тайлбар' : 'Notes'}</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s, i) => (
                <tr key={i} className="border-t border-[var(--fw-border)] align-top">
                  <th scope="row" className="px-4 py-2.5 text-left font-semibold">{s.name}</th>
                  <td className="px-4 py-2.5 fw-text-2">{s.what}</td>
                  <td className="px-4 py-2.5">
                    <B b={s.badge} isMn={isMn} />
                  </td>
                  <td className="px-4 py-2.5 fw-muted text-xs">{s.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="idx-h" className="grid md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h2 id="idx-h" className="text-xl font-bold flex items-center gap-2">
            {isMn ? 'Газрын зургийн эрсдэлийн индекс' : 'The map’s risk index'} <B b="MODELLED" isMn={isMn} />
          </h2>
          <p className="text-sm fw-text-2 leading-relaxed">
            {isMn
              ? 'Хорооны оноо = доорх 5 хүчин зүйлийн жигнэсэн нийлбэр (0–100), дээр нь өнөөдрийн цаг агаарын нөлөө (±). Жин нь ил тод тул хэн ч шалгаж, маргаж болно. Энэ нь гал гарах МАГАДЛАЛ биш — харьцуулсан эрсдэлийн индекс.'
              : 'Khoroo score = weighted sum of the 5 factors below (0–100) plus today’s weather effect (±). Weights are public so anyone can check or challenge them. It is a comparative index, NOT a probability.'}
          </p>
          <ul className="space-y-2">
            {weights.map(([name, w]) => (
              <li key={name}>
                <div className="flex justify-between text-sm">
                  <span className="fw-text-2">{name}</span>
                  <span className="fw-num font-bold">{Math.round(w * 100)}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--fw-surface-3)] overflow-hidden" aria-hidden="true">
                  <div className="h-full rounded-full bg-[var(--fw-accent)]" style={{ width: `${w * 100 * 2.5}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <h2 className="text-xl font-bold">{isMn ? 'Загварын карт (Model Card)' : 'Model card'}</h2>
          <dl className="text-sm space-y-2.5 fw-text-2">
            <div>
              <dt className="font-semibold fw-text">{isMn ? 'Юуг таамагладаг' : 'Predicts'}</dt>
              <dd>{isMn ? 'Хороо-сард ≥1 гал гарах магадлал (логистик регресс + Platt калибровк).' : 'Probability of ≥1 fire per khoroo-month (logistic regression + Platt calibration).'}</dd>
            </div>
            <div>
              <dt className="font-semibold fw-text">{isMn ? 'Зориулалт' : 'Intended use'}</dt>
              <dd>{isMn ? 'Урьдчилан сэргийлэх ажлыг аль хороонд төвлөрүүлэх, иргэдийг сэрэмжлүүлэх.' : 'Prioritising prevention work and warning residents.'}</dd>
            </div>
            <div>
              <dt className="font-semibold fw-text">{isMn ? 'Зориулалтын бус' : 'Not for'}</dt>
              <dd>{isMn ? 'Дуудлага хүлээн авах, хүч хуваарилах шууд шийдвэр, даатгалын үнэлгээ.' : 'Taking emergency calls, live dispatch decisions, insurance pricing.'}</dd>
            </div>
            <div>
              <dt className="font-semibold fw-text">{isMn ? 'Үнэлгээ' : 'Evaluation'}</dt>
              <dd>{isMn ? 'Цаг хугацааны 3 хуваалт (сургалт / калибровк / шалгалт), rolling-origin болон дүүрэг-нуух CV; ROC-AUC, PR-AUC, Brier, ECE.' : 'Three-way time split (fit / calibrate / test), rolling-origin and leave-one-district-out CV; ROC-AUC, PR-AUC, Brier, ECE.'}</dd>
            </div>
            <div>
              <dt className="font-semibold fw-text">{isMn ? 'Хязгаарлалт' : 'Limitations'}</dt>
              <dd>{isMn ? 'Бодит дуудлагын өгөгдөл одоогоор алга; хорооны хил ойролцоо; OSM зураглал бүрэн биш; гидрантын өгөгдөл байхгүй.' : 'No real call data yet; khoroo borders approximate; OSM mapping incomplete; no hydrant data.'}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="lab-wrap-h" className="space-y-3">
        <h2 id="lab-wrap-h" className="text-xl font-bold">{isMn ? 'Машин сургалт — шударгаар' : 'Machine learning — honestly'}</h2>
        <MlLab isMn={isMn} />
      </section>
    </div>
  );
};

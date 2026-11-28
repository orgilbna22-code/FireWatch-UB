import React from 'react';
import { Crosshair, Droplets, Hospital, LocateFixed, MapPin, Navigation, Phone, Route, Snowflake, TrafficCone } from 'lucide-react';
import { BADGE_STYLE, type DataBadge } from '../mapTheme';
import { useCountUp } from '../../../hooks/useCountUp';
import { OSM_HYDRANT_COUNT } from '../../../data/geo';
import type { ResponsePlan } from '../hooks/useResponsePlan';

const Badge: React.FC<{ b: DataBadge; isMn: boolean }> = ({ b, isMn }) => (
  <span className={BADGE_STYLE[b].cls}>{isMn ? BADGE_STYLE[b].mn : BADGE_STYLE[b].en}</span>
);

const ACCESS_EN: Record<string, string> = { Сайн: 'Good', Дунд: 'Fair', Муу: 'Poor', 'Маш муу': 'Very poor' };

const KIND: Record<ResponsePlan['point']['kind'], { mn: string; en: string; Icon: typeof MapPin }> = {
  gps: { mn: 'Таны байршил', en: 'Your location', Icon: LocateFixed },
  click: { mn: 'Сонгосон цэг', en: 'Clicked point', Icon: Crosshair },
  khoroo: { mn: 'Хорооны төв', en: 'Khoroo centre', Icon: MapPin },
  district: { mn: 'Дүүргийн төв', en: 'District centre', Icon: MapPin },
};

/**
 * "How far is help?" — giant km to the nearest fire station, an ETA RANGE that
 * reacts to rush hour and winter roads, the 2nd/3rd stations, nearest hospital,
 * hydrant availability and ger road access. Every figure is labelled.
 */
export const ResponseCard: React.FC<{ plan: ResponsePlan; isMn: boolean; onFocus: () => void }> = ({ plan, isMn, onFocus }) => {
  const { options, selected, estimate, point } = plan;
  const sel = options[selected] ?? options[0];
  const km = useCountUp(sel?.roadKm ?? 0, 700);
  if (!sel) return null;
  const c = estimate.conditions;
  const kind = KIND[point.kind];
  const isRoad = sel.roadMethod === 'osrm';

  return (
    <section className="fw-resp-card" aria-labelledby="resp-h">
      <div className="flex items-center justify-between gap-2">
        <h3 id="resp-h" className="fw-eyebrow flex items-center gap-1.5">
          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
          {isMn ? 'Гал команд хүртэл' : 'Distance to fire station'}
        </h3>
        <span className="fw-resp-kind">
          <kind.Icon className="w-3 h-3" aria-hidden="true" />
          {isMn ? kind.mn : kind.en}
        </span>
      </div>

      <button
        type="button"
        onClick={onFocus}
        className="fw-resp-hero"
        aria-label={
          isMn
            ? `${sel.roadKm} км, ${sel.etaMin[0]}–${sel.etaMin[1]} минут. Газрын зураг дээр замыг харуулах`
            : `${sel.roadKm} km, ${sel.etaMin[0]}–${sel.etaMin[1]} minutes. Show route on map`
        }
      >
        <span className="flex items-baseline gap-1.5">
          <span className="fw-resp-km fw-num">{km.toFixed(1)}</span>
          <span className="fw-resp-unit">{isMn ? 'км' : 'km'}</span>
        </span>
        <span className="flex flex-col items-end text-right">
          <span className="fw-resp-eta fw-num">
            {sel.etaMin[0]}–{sel.etaMin[1]}
            <span className="text-sm font-bold ml-1">{isMn ? 'мин' : 'min'}</span>
          </span>
          <span className="text-[11px] fw-muted">{isMn ? 'ирэх хугацаа (тооцоо)' : 'arrival (estimate)'}</span>
        </span>
      </button>

      <p className="text-sm font-semibold fw-text leading-snug mt-2">
        <span className="fw-num font-extrabold mr-1.5">{sel.station.code}</span>
        {isMn ? sel.station.nameMn : sel.station.nameEn}
      </p>
      <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[11px] fw-text-2">
        <span className="fw-num">
          {isRoad ? (isMn ? 'Замаар' : 'By road') : isMn ? 'Замаар ≈' : 'Road ≈'} {sel.roadKm.toFixed(1)} {isMn ? 'км' : 'km'}
        </span>
        <Badge b={isRoad ? 'REAL' : 'EST'} isMn={isMn} />
        <span aria-hidden="true">·</span>
        <span className="fw-num">
          {isMn ? 'Шулуун' : 'Straight'} {sel.straightKm.toFixed(1)} {isMn ? 'км' : 'km'}
        </span>
        <Badge b={sel.station.locationSource === 'osm' ? 'REAL' : 'DEMO'} isMn={isMn} />
      </div>

      {(c.rush || c.winter || estimate.accessPenaltyMin > 0) && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {c.rush && (
            <span className="fw-resp-chip fw-resp-chip--warm">
              <TrafficCone className="w-3 h-3" aria-hidden="true" />
              {isMn ? 'Оргил цаг · хурд −30%' : 'Rush hour · speed −30%'}
            </span>
          )}
          {c.winter && (
            <span className="fw-resp-chip fw-resp-chip--cool">
              <Snowflake className="w-3 h-3" aria-hidden="true" />
              {isMn ? 'Өвлийн зам · −15%' : 'Winter roads · −15%'}
            </span>
          )}
          {estimate.accessPenaltyMin > 0 && (
            <span className="fw-resp-chip">
              {isMn ? 'Гудамж нарийн' : 'Narrow lanes'} +{estimate.accessPenaltyMin} {isMn ? 'мин' : 'min'}
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mt-3">
        <button type="button" className="fw-btn fw-btn--outline !min-h-10 text-xs" onClick={onFocus}>
          <MapPin className="w-4 h-4" aria-hidden="true" />
          {isMn ? 'Зураг дээр' : 'Show on map'}
        </button>
        <button
          type="button"
          className="fw-btn fw-btn--outline !min-h-10 text-xs"
          onClick={() => {
            plan.requestRoad(selected);
            onFocus();
          }}
          disabled={plan.roadBusy || isRoad}
          aria-busy={plan.roadBusy}
        >
          <Route className="w-4 h-4" aria-hidden="true" />
          {plan.roadBusy ? (isMn ? 'Тооцож…' : 'Routing…') : isRoad ? (isMn ? 'Замаар ✓' : 'By road ✓') : isMn ? 'Замаар хэмжих' : 'Measure by road'}
        </button>
      </div>
      {plan.roadFailed && (
        <p className="text-[11px] text-[var(--fw-demo)] mt-1.5">
          {isMn ? 'Замын сервер хариу өгсөнгүй — шулуун × 1.35 тооцоог харуулж байна.' : 'Routing server unavailable — showing straight × 1.35 estimate.'}
        </p>
      )}

      {/* alternatives */}
      {options.length > 1 && (
        <ol className="mt-3 space-y-1" aria-label={isMn ? 'Бусад ойрын ангиуд' : 'Other nearby stations'}>
          {options.map((o, i) => (
            <li key={o.station.id}>
              <button
                type="button"
                onClick={() => plan.select(i)}
                aria-pressed={i === selected}
                className={`fw-resp-alt ${i === selected ? 'is-on' : ''}`}
              >
                <span className="fw-resp-rank fw-num">{i + 1}</span>
                <span className="fw-num text-xs font-bold fw-text shrink-0">{o.station.code}</span>
                <span className="min-w-0 flex-1 truncate text-left" title={isMn ? o.station.nameMn : o.station.nameEn}>
                  {isMn ? o.station.nameMn : o.station.nameEn}
                </span>
                <span className="fw-num text-xs fw-text-2 whitespace-nowrap">
                  {o.roadMethod === 'osrm' ? '' : '≈'}
                  {o.roadKm.toFixed(1)} {isMn ? 'км' : 'km'}
                </span>
                <span className="fw-num text-xs font-bold fw-text whitespace-nowrap w-14 text-right">
                  {o.etaMin[0]}–{o.etaMin[1]}′
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {/* other resources */}
      <dl className="mt-3 grid gap-1.5 text-xs">
        {estimate.hospital && (
          <div className="flex items-center gap-2 min-w-0">
            <dt className="flex items-center gap-1.5 fw-muted shrink-0">
              <Hospital className="w-3.5 h-3.5" aria-hidden="true" />
              {isMn ? 'Эмнэлэг' : 'Hospital'}
            </dt>
            <dd className="min-w-0 flex-1 truncate fw-text-2">{(isMn ? estimate.hospital.place.name : estimate.hospital.place.nameEn || estimate.hospital.place.name) ?? (isMn ? 'Нэргүй (OSM)' : 'Unnamed (OSM)')}</dd>
            <dd className="fw-num font-semibold fw-text whitespace-nowrap">
              {estimate.hospital.straightKm} {isMn ? 'км' : 'km'}
            </dd>
            <Badge b="REAL" isMn={isMn} />
          </div>
        )}
        <div className="flex items-center gap-2 min-w-0">
          <dt className="flex items-center gap-1.5 fw-muted shrink-0">
            <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
            {isMn ? 'Гидрант' : 'Hydrants'}
          </dt>
          <dd className="min-w-0 flex-1 truncate fw-text-2">
            {OSM_HYDRANT_COUNT > 0
              ? OSM_HYDRANT_COUNT
              : isMn
              ? 'Нээлттэй өгөгдөл алга (OSM-д 0)'
              : 'No open data (OSM has 0)'}
          </dd>
          <Badge b="OFF" isMn={isMn} />
        </div>
        {plan.access && (
          <div className="flex items-center gap-2 min-w-0">
            <dt className="flex items-center gap-1.5 fw-muted shrink-0">
              <TrafficCone className="w-3.5 h-3.5" aria-hidden="true" />
              {isMn ? 'Замын хүртээмж' : 'Road access'}
            </dt>
            <dd className="min-w-0 flex-1 fw-text-2">{isMn ? plan.access : ACCESS_EN[plan.access] ?? plan.access}</dd>
            <Badge b="MODELLED" isMn={isMn} />
          </div>
        )}
      </dl>

      <p className="fw-resp-note">
        <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          {isMn ? 'Яаралтай үед ' : 'In an emergency call '}
          <a href="tel:101" className="font-bold underline underline-offset-2">
            101
          </a>
          {isMn
            ? ' — энэ бол тооцоо, дуудлага хуваарилалт биш. Хурд ~'
            : ' — this is an estimate, not dispatch. Speed ~'}
          {c.speedKmh} {isMn ? 'км/ц' : 'km/h'}.
        </span>
      </p>
    </section>
  );
};

import React from 'react';
import { Crosshair, Search, Table2, WifiOff, X } from 'lucide-react';
import type { LiveWeather } from '../../../hooks/liveWeather';
import { formatUbStamp } from '../../../utils/ubTime';
import { agoText, useMinutesAgo } from '../../common/PWAStatus';

/** First-visit quick start: "how risky is my area?" in ≤ 3 taps. */
export const WelcomeCard: React.FC<{
  isMn: boolean;
  onLocate: () => void;
  onSearch: () => void;
  onTable: () => void;
  onDismiss: () => void;
}> = ({ isMn, onLocate, onSearch, onTable, onDismiss }) => (
  <section className="fw-panel fw-panel-solid p-4 w-[min(92vw,360px)] fw-sheet-in" aria-labelledby="fw-welcome-h">
    <div className="flex items-start gap-2">
      <h2 id="fw-welcome-h" className="text-base font-bold fw-text flex-1 leading-snug">
        {isMn ? 'Таны хорооны галын эрсдэл ямар байна?' : 'How risky is your khoroo?'}
      </h2>
      <button type="button" onClick={onDismiss} className="fw-btn fw-icon-btn !w-8 !h-8 !min-h-8" aria-label={isMn ? 'Хаах' : 'Dismiss'}>
        <X className="w-4 h-4" />
      </button>
    </div>
    <p className="text-sm fw-text-2 mt-1">
      {isMn
        ? 'Байршлаа ашиглах эсвэл хороогоо хайгаад эрсдэл, шалтгаан, хийх зүйлээ хар.'
        : 'Use your location or search your khoroo to see the risk, why, and what to do.'}
    </p>
    <div className="grid grid-cols-2 gap-2 mt-3">
      <button type="button" className="fw-btn fw-btn--primary !min-h-11" onClick={onLocate}>
        <Crosshair className="w-4 h-4" aria-hidden="true" />
        {isMn ? 'Миний байршил' : 'My location'}
      </button>
      <button type="button" className="fw-btn fw-btn--outline !min-h-11" onClick={onSearch}>
        <Search className="w-4 h-4" aria-hidden="true" />
        {isMn ? 'Хороо хайх' : 'Search'}
      </button>
    </div>
    <button type="button" className="fw-btn w-full mt-1 text-xs fw-muted" onClick={onTable}>
      <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
      {isMn ? 'Эсвэл хүснэгтээр харах' : 'Or browse as a table'}
    </button>
  </section>
);

export const WeatherChip: React.FC<{ isMn: boolean; live: LiveWeather; cityAvg: number }> = ({ isMn, live, cityAvg }) => {
  const isLive = live.status === 'live';
  const ago = useMinutesAgo(live.fetchedAtMs);
  const old = ago != null && ago > 30;
  return (
    <span
      className="flex items-center gap-2 px-2.5 h-10 rounded-[10px] bg-[var(--fw-surface-2)] text-xs fw-num whitespace-nowrap"
      title={`${live.provider} · ${formatUbStamp(live.fetchedAtMs)}`}
    >
      {isLive ? (
        <span className={`fw-fresh ${old ? 'is-old' : ''}`}>
          <span className="fw-live-dot" aria-hidden="true" />
        </span>
      ) : (
        <WifiOff className="w-3.5 h-3.5 fw-muted" aria-hidden="true" />
      )}
      <span className="fw-text font-bold">
        {isMn ? 'УБ' : 'UB'} {cityAvg}
      </span>
      <span className="fw-muted">
        {live.tempCelsius}° · {Math.round(live.windSpeedKmh)} {isMn ? 'км/ц' : 'km/h'} · FWI {live.fireWeatherIndex}
      </span>
      <span className={isLive ? 'fw-badge fw-badge--real' : 'fw-badge fw-badge--off'}>
        {isLive ? 'LIVE' : live.status === 'stale' ? (isMn ? 'ХУУЧИН' : 'STALE') : isMn ? 'АЛГА' : 'N/A'}
      </span>
      {live.fetchedAtMs ? (
        <span className={`fw-fresh ${old ? 'is-old' : ''}`} title={isMn ? 'Цаг агаар шинэчилсэн' : 'Weather updated'}>
          {agoText(ago, isMn)}
        </span>
      ) : null}
    </span>
  );
};

export const StatusBanner: React.FC<{ tone: 'warn' | 'info'; children: React.ReactNode; onClose?: () => void; isMn: boolean }> = ({
  tone,
  children,
  onClose,
  isMn,
}) => (
  <div
    role="status"
    className={`fw-panel px-3 py-2 text-xs flex items-center gap-2 max-w-[min(92vw,520px)] ${
      tone === 'warn' ? '!bg-[var(--fw-demo-bg)] text-[var(--fw-demo)]' : 'text-[var(--fw-text-2)]'
    }`}
  >
    <span className="flex-1">{children}</span>
    {onClose && (
      <button type="button" onClick={onClose} className="fw-btn !min-h-7 !px-1.5" aria-label={isMn ? 'Хаах' : 'Dismiss'}>
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

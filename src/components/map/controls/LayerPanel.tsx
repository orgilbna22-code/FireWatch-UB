import React from 'react';
import { Layers, X } from 'lucide-react';
import { BADGE_STYLE } from '../mapTheme';
import { LAYER_CATALOG, SECTION_TITLES, type CatalogId, type LayerInfo } from '../layers/catalog';

interface Props {
  isMn: boolean;
  visible: Partial<Record<CatalogId, boolean>>;
  onToggle: (id: CatalogId, on: boolean) => void;
  stamps: { osm: string; weather: string; computed: string };
  is3D: boolean;
  firmsConfigured: boolean | null;
  onClose: () => void;
}

export const LayerPanel: React.FC<Props> = ({ isMn, visible, onToggle, stamps, is3D, firmsConfigured, onClose }) => {
  const sections = Object.keys(SECTION_TITLES) as LayerInfo['section'][];

  const unavailableReason = (l: LayerInfo): string | null => {
    if (l.unavailableMn) return isMn ? l.unavailableMn : l.unavailableEn ?? null;
    if (l.id === 'firms' && firmsConfigured === false)
      return isMn ? 'Серверт FIRMS_MAP_KEY тохируулаагүй' : 'FIRMS_MAP_KEY not configured on server';
    if (l.only3d && !is3D) return isMn ? '3D горимд идэвхжинэ' : 'Available in 3D mode';
    return null;
  };

  const stampFor = (l: LayerInfo) =>
    l.stamp === 'osm'
      ? `OSM · ${stamps.osm}`
      : l.stamp === 'weather'
      ? stamps.weather
      : l.stamp === 'computed'
      ? stamps.computed
      : null;

  return (
    <section
      className="fw-panel fw-panel-solid w-[min(92vw,380px)] max-h-[min(72vh,640px)] flex flex-col fw-sheet-in"
      aria-label={isMn ? 'Давхаргууд' : 'Layers'}
    >
      <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-[var(--fw-border)]">
        <h2 className="flex items-center gap-2 text-sm font-bold fw-text">
          <Layers className="w-4 h-4" aria-hidden="true" />
          {isMn ? 'Давхаргууд' : 'Layers'}
        </h2>
        <button type="button" className="fw-btn fw-icon-btn !w-8 !h-8 !min-h-8" onClick={onClose} aria-label={isMn ? 'Хаах' : 'Close'}>
          <X className="w-4 h-4" />
        </button>
      </header>
      <div className="overflow-y-auto px-2 py-2 space-y-3">
        {sections.map((sec) => (
          <div key={sec}>
            <h3 className="fw-eyebrow px-2 pb-1">{isMn ? SECTION_TITLES[sec].mn : SECTION_TITLES[sec].en}</h3>
            <ul className="space-y-0.5">
              {LAYER_CATALOG.filter((l) => l.section === sec).map((l) => {
                const reason = unavailableReason(l);
                const on = Boolean(visible[l.id]) && !reason;
                const badge = BADGE_STYLE[reason && l.badge !== 'OFF' ? 'OFF' : l.badge];
                const stamp = stampFor(l);
                const inputId = `layer-${l.id}`;
                return (
                  <li key={l.id}>
                    <label
                      htmlFor={inputId}
                      className={`flex items-start gap-3 px-2 py-2 rounded-[10px] ${
                        reason ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--fw-surface-2)]'
                      }`}
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        role="switch"
                        className="fw-sr-only peer"
                        checked={on}
                        disabled={Boolean(reason)}
                        onChange={(e) => onToggle(l.id, e.target.checked)}
                      />
                      <span className="fw-switch mt-0.5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--fw-accent)]" data-on={on} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold fw-text">{isMn ? l.titleMn : l.titleEn}</span>
                          <span className={badge.cls}>{isMn ? badge.mn : badge.en}</span>
                        </span>
                        <span className="block text-xs fw-muted leading-snug mt-0.5">
                          {reason ?? (isMn ? l.descMn : l.descEn)}
                        </span>
                        <span className="block text-[11px] fw-muted mt-0.5 fw-num">
                          {isMn ? l.sourceMn : l.sourceEn}
                          {stamp ? ` · ${stamp}` : ''}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};

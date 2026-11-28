import React, { useEffect, useRef, useState } from 'react';
import { Clock, Layers, Map as MapIcon, Table2 } from 'lucide-react';
import type { DistrictData, KhorooData } from '../../../types';
import { BASEMAPS, type BasemapId } from '../mapTheme';
import { MapSearch, type SearchHit } from './MapSearch';

interface Props {
  isMn: boolean;
  districts: DistrictData[];
  khoroos: KhorooData[];
  onPick: (hit: SearchHit) => void;
  basemap: BasemapId;
  onBasemap: (b: BasemapId) => void;
  layersOpen: boolean;
  onLayers: () => void;
  activeLayerCount: number;
  timeOpen: boolean;
  onTime: () => void;
  tableOpen: boolean;
  onTable: () => void;
  weatherChip: React.ReactNode;
}

export const MapToolbar: React.FC<Props> = ({
  isMn,
  districts,
  khoroos,
  onPick,
  basemap,
  onBasemap,
  layersOpen,
  onLayers,
  activeLayerCount,
  timeOpen,
  onTime,
  tableOpen,
  onTable,
  weatherChip,
}) => {
  const [baseOpen, setBaseOpen] = useState(false);
  const baseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!baseOpen) return;
    const onDown = (e: MouseEvent) => {
      if (baseRef.current && !baseRef.current.contains(e.target as Node)) setBaseOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBaseOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [baseOpen]);

  return (
    <div className="fw-panel p-1.5 flex items-center gap-1 w-full lg:w-auto" role="toolbar" aria-label={isMn ? 'Газрын зургийн хэрэгсэл' : 'Map tools'}>
      <div className="flex-1 lg:w-[340px] min-w-0">
        <MapSearch isMn={isMn} districts={districts} khoroos={khoroos} onPick={onPick} />
      </div>
      <span className="fw-divider hidden sm:block" aria-hidden="true" />
      <div className="relative" ref={baseRef}>
        <button
          type="button"
          className="fw-btn fw-icon-btn sm:!w-auto sm:!px-2.5"
          aria-haspopup="menu"
          aria-expanded={baseOpen}
          onClick={() => setBaseOpen((o) => !o)}
          title={isMn ? 'Суурь зураг' : 'Basemap'}
        >
          <MapIcon className="w-4 h-4" aria-hidden="true" />
          <span className="hidden xl:inline text-xs">{isMn ? 'Суурь' : 'Base'}</span>
          <span className="fw-sr-only">{isMn ? 'Суурь зураг сонгох' : 'Choose basemap'}</span>
        </button>
        {baseOpen && (
          <div role="menu" className="absolute right-0 top-full mt-2 fw-panel fw-panel-solid p-1.5 w-64 z-30 fw-sheet-in">
            {BASEMAPS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="menuitemradio"
                aria-checked={basemap === b.id}
                onClick={() => {
                  onBasemap(b.id);
                  setBaseOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left hover:bg-[var(--fw-surface-2)] ${
                  basemap === b.id ? 'ring-2 ring-[var(--fw-accent)]' : ''
                }`}
              >
                <span className="w-9 h-9 rounded-lg shrink-0 border border-[var(--fw-border)]" style={{ background: b.swatch }} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold fw-text">{isMn ? b.labelMn : b.labelEn}</span>
                  <span className="block text-[11px] fw-muted leading-tight">{isMn ? b.hintMn : b.hintEn}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="fw-btn fw-icon-btn sm:!w-auto sm:!px-2.5" aria-pressed={layersOpen} onClick={onLayers} title={isMn ? 'Давхаргууд' : 'Layers'}>
        <Layers className="w-4 h-4" aria-hidden="true" />
        <span className="hidden xl:inline text-xs">{isMn ? 'Давхарга' : 'Layers'}</span>
        <span className="fw-num text-[10px] font-bold px-1 rounded bg-[var(--fw-accent)] text-white" aria-label={isMn ? `${activeLayerCount} идэвхтэй` : `${activeLayerCount} active`}>
          {activeLayerCount}
        </span>
      </button>
      <button type="button" className="fw-btn fw-icon-btn sm:!w-auto sm:!px-2.5" aria-pressed={timeOpen} onClick={onTime} title={isMn ? 'Цагийн дагуух эрсдэл' : 'Risk over time'}>
        <Clock className="w-4 h-4" aria-hidden="true" />
        <span className="hidden xl:inline text-xs">{isMn ? 'Хугацаа' : 'Time'}</span>
        <span className="fw-sr-only">{isMn ? 'Цагийн гулсуур' : 'Time slider'}</span>
      </button>
      <button type="button" className="fw-btn fw-icon-btn sm:!w-auto sm:!px-2.5" aria-pressed={tableOpen} onClick={onTable} title={isMn ? 'Хүснэгтээр харах' : 'Table view'}>
        <Table2 className="w-4 h-4" aria-hidden="true" />
        <span className="hidden xl:inline text-xs">{isMn ? 'Хүснэгт' : 'Table'}</span>
        <span className="fw-sr-only">{isMn ? 'Эрсдэлийг хүснэгтээр харах' : 'Show risk as a table'}</span>
      </button>
      <span className="hidden 2xl:flex">{weatherChip}</span>
    </div>
  );
};

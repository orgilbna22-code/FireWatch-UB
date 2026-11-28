import React from 'react';
import { Compass, Crosshair, Loader2, Minus, Plus } from 'lucide-react';
import type { Map as MLMap } from 'maplibre-gl';

interface Props {
  isMn: boolean;
  map: MLMap | null;
  is3D: boolean;
  onToggle3D: () => void;
  bearing: number;
  onLocate: () => void;
  locating: boolean;
  reducedMotion: boolean;
}

/** Vertical stack of camera controls (bigger hit targets than the default MapLibre controls). */
export const ViewControls: React.FC<Props> = ({ isMn, map, is3D, onToggle3D, bearing, onLocate, locating, reducedMotion }) => {
  const dur = reducedMotion ? 0 : 300;
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={isMn ? 'Харагдацын удирдлага' : 'View controls'}>
      <button
        type="button"
        onClick={onToggle3D}
        aria-pressed={is3D}
        className="fw-panel fw-btn fw-icon-btn !rounded-[12px] fw-num text-xs font-extrabold"
        title={isMn ? '2D / 3D (налуу, газрын гадарга, барилга)' : '2D / 3D (pitch, terrain, buildings)'}
      >
        {is3D ? '3D' : '2D'}
        <span className="fw-sr-only">{isMn ? 'Гурван хэмжээст горим' : 'Three-dimensional mode'}</span>
      </button>
      <div className="fw-panel flex flex-col overflow-hidden !rounded-[12px]">
        <button type="button" className="fw-btn fw-icon-btn !rounded-none" onClick={() => map?.zoomIn({ duration: dur })} aria-label={isMn ? 'Ойртуулах' : 'Zoom in'}>
          <Plus className="w-4 h-4" />
        </button>
        <span className="h-px bg-[var(--fw-border)]" aria-hidden="true" />
        <button type="button" className="fw-btn fw-icon-btn !rounded-none" onClick={() => map?.zoomOut({ duration: dur })} aria-label={isMn ? 'Холдуулах' : 'Zoom out'}>
          <Minus className="w-4 h-4" />
        </button>
      </div>
      <button
        type="button"
        className="fw-panel fw-btn fw-icon-btn !rounded-[12px]"
        onClick={() => map?.easeTo({ bearing: 0, pitch: is3D ? 55 : 0, duration: dur })}
        aria-label={isMn ? 'Хойд зүг рүү эргүүлэх' : 'Reset north'}
        title={isMn ? 'Хойд зүг' : 'North up'}
      >
        <Compass className="w-4 h-4 transition-transform" style={{ transform: `rotate(${-bearing}deg)` }} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="fw-panel fw-btn fw-icon-btn !rounded-[12px] text-[var(--fw-accent)]"
        onClick={onLocate}
        disabled={locating}
        aria-label={isMn ? 'Миний байршлын эрсдэл' : 'Risk at my location'}
        title={isMn ? 'Миний байршил' : 'My location'}
      >
        {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className="w-4 h-4" />}
      </button>
    </div>
  );
};

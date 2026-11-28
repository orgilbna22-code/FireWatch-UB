import React, { useState } from 'react';
import type { BasemapId } from '../mapTheme';

/**
 * Data/tiles credit, rendered by React so it is on screen with the rest of the
 * map UI — not ~3 s later when the lazily loaded MapLibre engine has started
 * (its own control waited for that; on mobile it was the LCP element).
 * Same credits MapLibre would show for our styles. When a deployment points
 * VITE_MAP_STYLE_BASE at another tile server we can't know its credits, so
 * RiskMap falls back to MapLibre's native control (see `CUSTOM_STYLE_BASE`).
 * Narrow screens: compact "© OpenStreetMap ⓘ" that expands to the full list
 * (same idea as MapLibre's compact attribution), so it never covers the legend.
 */
const OFM = [
  { t: 'OpenFreeMap', href: 'https://openfreemap.org' },
  { t: '© OpenMapTiles', href: 'https://www.openmaptiles.org/' },
  { t: 'Data © OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
];

export const MapAttribution: React.FC<{ basemap: BasemapId; terrain: boolean; isMn: boolean }> = ({ basemap, terrain, isMn }) => {
  const [open, setOpen] = useState(false);
  const items = [
    ...(basemap === 'satellite' ? [{ t: 'Imagery © Esri, Maxar, Earthstar Geographics', href: 'https://www.esri.com/' }] : []),
    ...OFM,
    ...(terrain ? [{ t: 'Terrain: Mapzen/Tilezen (AWS Open Data)', href: 'https://registry.opendata.aws/terrain-tiles/' }] : []),
  ];
  return (
    <div className={`fw-attrib ${open ? 'is-open' : ''}`} aria-label={isMn ? 'Газрын зургийн эх сурвалж' : 'Map data credits'} role="contentinfo">
      <span className="fw-attrib-full" id="fw-attrib-full">
        {items.map((it, i) => (
          <React.Fragment key={it.t}>
            {i > 0 && ' '}
            <a href={it.href} target="_blank" rel="noopener noreferrer">
              {it.t}
            </a>
          </React.Fragment>
        ))}
      </span>
      <button
        type="button"
        className="fw-attrib-toggle fw-hit"
        aria-expanded={open}
        aria-controls="fw-attrib-full"
        onClick={() => setOpen((o) => !o)}
        aria-label={isMn ? '© OpenStreetMap — бүх эх сурвалжийг харах' : '© OpenStreetMap — show all credits'}
      >
        {open ? '×' : '© OpenStreetMap ⓘ'}
      </button>
    </div>
  );
};

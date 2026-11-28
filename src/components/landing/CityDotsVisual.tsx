import React, { useEffect, useRef, useState } from 'react';
import type { KhorooData } from '../../types';
import { UB_KHOROOS } from '../../data/ubGeoData';
import { assignCellsToKhoroos, type GerGridData } from '../map/core/mapData';
import { RISK_COLORS } from '../map/mapTheme';
import { riskLevelFromScore } from '../../utils/riskEngine';

/** Urban core of Ulaanbaatar shown in the hero (lng/lat). */
const VIEW = { west: 106.66, east: 107.2, south: 47.82, north: 48.02 };

interface Props {
  khoroos: KhorooData[];
  isMn: boolean;
}

/**
 * Hero visual: the REAL OSM settlement grid of UB drawn ONCE to a canvas as a
 * glowing dot-matrix coloured by today's modelled khoroo risk, then tilted in
 * CSS 3D with a slow float. No per-frame JS; the 52 kB grid chunk loads after
 * first paint so it never delays LCP.
 */
export const CityDotsVisual: React.FC<Props> = ({ khoroos, isMn }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [grid, setGrid] = useState<GerGridData | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      import('../../data/geo/ubGerGrid.json').then((m) => alive && setGrid((m.default ?? m) as unknown as GerGridData));
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(load, { timeout: 900 });
    else window.setTimeout(load, 300);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !grid) return;
    const owners = assignCellsToKhoroos(grid, UB_KHOROOS);
    const scoreById = new Map(khoroos.map((k) => [k.id, k.riskScore]));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 640;
    const H = Math.round(W * ((VIEW.north - VIEW.south) / ((VIEW.east - VIEW.west) * Math.cos((47.92 * Math.PI) / 180))));
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);
    const { grid: g } = grid;
    const cellPx = (g.dLng / (VIEW.east - VIEW.west)) * W;
    grid.cells.forEach(([r, c, , all], i) => {
      const o = owners[i];
      if (o < 0 || all < 4) return;
      const lng = g.west + (c + 0.5) * g.dLng;
      const lat = g.south + (r + 0.5) * g.dLat;
      if (lng < VIEW.west || lng > VIEW.east || lat < VIEW.south || lat > VIEW.north) return;
      const x = ((lng - VIEW.west) / (VIEW.east - VIEW.west)) * W;
      const y = (1 - (lat - VIEW.south) / (VIEW.north - VIEW.south)) * H;
      const score = scoreById.get(UB_KHOROOS[o].id) ?? UB_KHOROOS[o].riskScore;
      const level = riskLevelFromScore(score);
      const d = Math.min(1, Math.log1p(all) / Math.log1p(320));
      const rad = cellPx * (0.2 + 0.26 * d);
      ctx.fillStyle = RISK_COLORS[level];
      if (level === 'very_high' || level === 'high') {
        ctx.shadowColor = RISK_COLORS[level];
        ctx.shadowBlur = 6;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    });
    setDrawn(true);
  }, [grid, khoroos]);

  return (
    <div className="fw-city-stage" aria-hidden="true">
      <div className="fw-city-float">
        <div className={`fw-city-plane ${drawn ? 'is-ready' : ''}`}>
          <canvas ref={canvasRef} className="fw-city-canvas" />
          {!drawn && <div className="fw-city-skeleton fw-skeleton" />}
        </div>
      </div>
      <span className="fw-city-caption fw-num">
        {isMn ? 'Улаанбаатар · бодит OSM барилгатай 3 713 нүд' : 'Ulaanbaatar · 3,713 real OSM building cells'}
      </span>
    </div>
  );
};

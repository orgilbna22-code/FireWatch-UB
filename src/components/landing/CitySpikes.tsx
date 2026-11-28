import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapIcon, MousePointerClick } from 'lucide-react';
import type { DistrictData, KhorooData, RiskLevel } from '../../types';
import { UB_FIRE_STATIONS, UB_KHOROOS } from '../../data/ubGeoData';
import { districtOuterRing } from '../../data/geo';
import { assignCellsToKhoroos, type GerGridData } from '../map/core/mapData';
import { BADGE_STYLE, RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN } from '../map/mapTheme';
import { riskLevelFromScore } from '../../utils/riskEngine';
import {
  buildScene,
  fitBounds,
  groupAtGround,
  inHeroView,
  mixHex,
  PROJ,
  projectGround,
  riseAt,
  type Fit,
  type SpikeInput,
  type SpikeScene,
} from './spikeGeometry';

const LEVELS: RiskLevel[] = ['low', 'moderate', 'high', 'very_high'];
const INTRO_MS = 1700;
const FADE_MS = 200;
const DIM_STEPS = 8;
/** Ground size of one grid cell (0.004° lat ≈ 0.006° lng at UB) in km. */
const CELL_KM = 0.445;
/** Stage aspect (width / height) — fixed so the hero never shifts when the grid arrives. */
export const SPIKES_ASPECT = 1.72;
const PAD = { x: 8, top: 10, bottom: 14 };

interface Palette {
  dark: boolean;
  /** [level][dimStep] colour of the lit (left) and shaded (right) spike face. */
  left: string[][];
  right: string[][];
  ground: string;
  /** Outline of the hovered / selected district. */
  focus: string;
  wash: string;
  station: string;
}

function makePalette(dark: boolean): Palette {
  // Close to the stage background, so unselected districts recede instead of forming a grey mass.
  const mutedL = dark ? '#262d48' : '#dfe4ee';
  const mutedR = dark ? '#1e243b' : '#d1d7e4';
  const left: string[][] = [];
  const right: string[][] = [];
  LEVELS.forEach((lv) => {
    const c = RISK_COLORS[lv];
    const l = dark ? mixHex(c, '#ffffff', 0.3) : c;
    const r = dark ? c : mixHex(c, '#000000', 0.22);
    left.push(Array.from({ length: DIM_STEPS + 1 }, (_, s) => mixHex(l, mutedL, s / DIM_STEPS)));
    right.push(Array.from({ length: DIM_STEPS + 1 }, (_, s) => mixHex(r, mutedR, s / DIM_STEPS)));
  });
  return {
    dark,
    left,
    right,
    ground: dark ? 'rgba(165,180,230,0.30)' : 'rgba(30,41,80,0.22)',
    focus: dark ? '#f5f7ff' : '#0b1020',
    wash: dark ? 'rgba(255,255,255,0.05)' : 'rgba(11,16,32,0.04)',
    station: dark ? '#f5f7ff' : '#0b1020',
  };
}

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

interface Props {
  khoroos: KhorooData[];
  districts: DistrictData[];
  isMn: boolean;
  /** Opens the map at this district. */
  onOpenDistrict: (districtId: string) => void;
}

interface GroupInfo {
  id: string;
  name: string;
  score: number;
  level: RiskLevel;
  buildings: number;
  stations: number;
  /** Building-weighted ground anchor, projected units. */
  ax: number;
  ay: number;
}

interface LabelPos {
  g: number;
  left: number;
  top: number;
}

/**
 * Landing hero: a spike map of Ulaanbaatar. Every ~450 m cell of the REAL OSM
 * building grid is one spike — height = buildings in it, colour = today's
 * MODELLED khoroo risk — standing on the real district outlines, with the OSM
 * fire stations as beacons. Spikes rise once from Sükhbaatar Square outwards;
 * after that nothing moves unless the visitor points at a district.
 *
 * Canvas 2D, no shadowBlur (pre-rendered glow sprite instead), painted only
 * while something changes. The 52 kB grid loads after first paint.
 */
export const CitySpikes: React.FC<Props> = ({ khoroos, districts, isMn, onOpenDistrict }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [grid, setGrid] = useState<GerGridData | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState(-1);
  const [selected, setSelected] = useState(-1);
  const [ready, setReady] = useState(false);
  /** The "click a district" hint stays until the visitor first points at or picks a district. */
  const [touched, setTouched] = useState(false);

  // ---- data ---------------------------------------------------------------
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

  const districtIndex = useMemo(() => new Map(districts.map((d, i) => [d.id, i])), [districts]);

  const built = useMemo(() => {
    if (!grid) return null;
    const owners = assignCellsToKhoroos(grid, UB_KHOROOS);
    const scoreById = new Map(khoroos.map((k) => [k.id, k.riskScore]));
    const inputs: SpikeInput[] = [];
    const buildingsByGroup = new Float64Array(districts.length);
    const { grid: g } = grid;
    grid.cells.forEach(([r, c, , all], i) => {
      const o = owners[i];
      if (o < 0) return;
      const k = UB_KHOROOS[o];
      const group = districtIndex.get(k.districtId);
      if (group === undefined) return;
      buildingsByGroup[group] += all;
      if (all < PROJ.minBuildings) return;
      const lng = g.west + (c + 0.5) * g.dLng;
      const lat = g.south + (r + 0.5) * g.dLat;
      if (!inHeroView(lng, lat)) return;
      const level = LEVELS.indexOf(riskLevelFromScore(scoreById.get(k.id) ?? k.riskScore));
      inputs.push({ lng, lat, buildings: all, group, level });
    });
    const scene = buildScene(inputs);
    // Building-weighted anchors per district (only districts with a real presence in view).
    const sum = new Float64Array(districts.length * 3);
    const count = new Int32Array(districts.length);
    for (let i = 0; i < scene.n; i++) {
      const gI = scene.group[i];
      const w = scene.h[i] + 0.05;
      sum[gI * 3] += scene.x[i] * w;
      sum[gI * 3 + 1] += scene.y[i] * w;
      sum[gI * 3 + 2] += w;
      count[gI]++;
    }
    const groups: (GroupInfo | null)[] = districts.map((d, gI) => {
      if (count[gI] < 15) return null;
      return {
        id: d.id,
        name: isMn ? d.nameMn : d.nameEn,
        score: d.riskScore,
        level: d.riskLevel ?? riskLevelFromScore(d.riskScore),
        buildings: Math.round(buildingsByGroup[gI]),
        stations: UB_FIRE_STATIONS.filter((s) => s.locationSource === 'osm' && s.districtId === d.id).length,
        ax: sum[gI * 3] / sum[gI * 3 + 2],
        ay: sum[gI * 3 + 1] / sum[gI * 3 + 2],
      };
    });
    const stations = UB_FIRE_STATIONS.filter(
      (s) => s.locationSource === 'osm' && inHeroView(s.coordinates[1], s.coordinates[0])
    ).map((s) => projectGround(s.coordinates[1], s.coordinates[0]));
    const visible = groups.filter((x): x is GroupInfo => !!x);
    const top = visible.reduce<GroupInfo | null>((m, x) => (!m || x.score > m.score ? x : m), null);
    return { scene, groups, stations, topGroup: top ? districtIndex.get(top.id) ?? -1 : -1 };
  }, [grid, khoroos, districts, districtIndex, isMn]);

  const fit: Fit | null = useMemo(
    () => (built && size ? fitBounds(built.scene.bounds, size.w, size.h, PAD) : null),
    [built, size]
  );

  // ---- paint loop (refs so pointer moves never re-render React) ------------
  const st = useRef({
    scene: null as SpikeScene | null,
    fit: null as Fit | null,
    stations: [] as [number, number][],
    outlines: [] as { group: number; ring: [number, number][] }[],
    palette: makePalette(isDark()),
    introStart: 0,
    t: 0,
    f: 0,
    fTarget: 0,
    dimGroup: -1,
    hoverGroup: -1,
    selGroup: -1,
    lastFrame: 0,
    raf: 0,
    ground: null as HTMLCanvasElement | null,
    groundKey: '',
    glow: null as HTMLCanvasElement | null,
    reduced: prefersReducedMotion(),
    w: 0,
    h: 0,
  });

  const paint = useCallback((now: number) => {
    const s = st.current;
    s.raf = 0;
    const canvas = canvasRef.current;
    if (!canvas || !s.fit || !s.scene) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dt = s.lastFrame ? Math.min(64, now - s.lastFrame) : 16;
    s.lastFrame = now;
    s.t = s.reduced ? 1 : Math.min(1, (now - s.introStart) / INTRO_MS);
    if (s.reduced) s.f = s.fTarget;
    else if (s.f !== s.fTarget) {
      const d = dt / FADE_MS;
      s.f = s.fTarget > s.f ? Math.min(s.fTarget, s.f + d) : Math.max(s.fTarget, s.f - d);
    }
    if (s.f === 0 && s.fTarget === 0) s.dimGroup = -1;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w: W, h: H, fit: F, scene: S, palette: P } = s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Ground: real district outlines with a soft elliptical fade, cached per size/theme/highlight.
    const key = `${W}x${H}:${P.dark}:${s.hoverGroup}:${s.selGroup}:${dpr}`;
    if (s.groundKey !== key) {
      s.ground = renderGround(s, dpr);
      s.groundKey = key;
    }
    if (s.ground) ctx.drawImage(s.ground, 0, 0, W, H);

    const sc = F.scale;
    const half = Math.max(0.8, CELL_KM * sc * 0.27);
    const nose = half * 0.38;
    const dimStep = Math.round(s.f * DIM_STEPS);

    // Footprint: one soft dot per settled cell, so the city's real shape reads even where spikes are short.
    const dot = Math.max(0.8, CELL_KM * sc * 0.3);
    ctx.globalAlpha = P.dark ? 0.55 : 0.45;
    for (let i = 0; i < S.n; i++) {
      const a = s.t >= 1 ? 1 : Math.min(1, s.t * 3);
      if (a <= 0) break;
      const step = s.dimGroup >= 0 && S.group[i] !== s.dimGroup ? dimStep : 0;
      ctx.fillStyle = P.right[S.level[i]][step];
      ctx.beginPath();
      ctx.ellipse(F.ox + S.x[i] * sc, F.oy + S.y[i] * sc, dot, dot * PROJ.tilt, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < S.n; i++) {
      const rise = s.t >= 1 ? 1 : riseAt(s.t, S.delay[i]);
      if (rise <= 0) continue;
      const gx = F.ox + S.x[i] * sc;
      const gy = F.oy + S.y[i] * sc;
      const h = Math.max(1.6, S.h[i] * sc) * rise;
      const step = s.dimGroup >= 0 && S.group[i] !== s.dimGroup ? dimStep : 0;
      const lv = S.level[i];
      ctx.fillStyle = P.left[lv][step];
      ctx.beginPath();
      ctx.moveTo(gx - half, gy);
      ctx.lineTo(gx, gy - h);
      ctx.lineTo(gx, gy + nose);
      ctx.fill();
      ctx.fillStyle = P.right[lv][step];
      ctx.beginPath();
      ctx.moveTo(gx, gy + nose);
      ctx.lineTo(gx, gy - h);
      ctx.lineTo(gx + half, gy);
      ctx.fill();
    }

    // Ember glow on the tips of very-high-risk spikes (dark theme only; additive blend reads as light).
    if (P.dark && s.glow) {
      ctx.globalCompositeOperation = 'lighter';
      const r = Math.max(4, half * 2.6);
      for (let i = 0; i < S.n; i++) {
        if (S.level[i] !== 3) continue;
        if (s.dimGroup >= 0 && S.group[i] !== s.dimGroup && dimStep > DIM_STEPS / 2) continue;
        const rise = s.t >= 1 ? 1 : riseAt(s.t, S.delay[i]);
        if (rise < 0.6) continue;
        ctx.globalAlpha = 0.32 * rise;
        const gx = F.ox + S.x[i] * sc;
        const ty = F.oy + S.y[i] * sc - Math.max(1.6, S.h[i] * sc) * rise;
        ctx.drawImage(s.glow, gx - r, ty - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Fire stations (REAL OSM): a beacon line and a ground ring, fading in at the end of the intro.
    const sa = s.reduced ? 1 : Math.min(1, Math.max(0, (s.t - 0.55) / 0.45));
    if (sa > 0) {
      ctx.globalAlpha = sa;
      ctx.strokeStyle = P.station;
      ctx.fillStyle = P.station;
      // Sized with the map so they never dominate a phone-width stage.
      const beam = Math.min(16, Math.max(6, sc * 1.1));
      const ring = Math.min(4.5, Math.max(2.4, sc * 0.32));
      const head = Math.min(2.4, Math.max(1.4, sc * 0.17));
      ctx.lineWidth = sc < 9 ? 1 : 1.25;
      for (const [x, y] of s.stations) {
        const gx = F.ox + x * sc;
        const gy = F.oy + y * sc;
        ctx.beginPath();
        ctx.ellipse(gx, gy, ring, ring * PROJ.tilt, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy - beam);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(gx, gy - beam, head, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (s.t < 1 || s.f !== s.fTarget) s.raf = requestAnimationFrame(paint);
    else s.lastFrame = 0;
  }, []);

  const requestPaint = useCallback(() => {
    const s = st.current;
    if (!s.raf) s.raf = requestAnimationFrame(paint);
  }, [paint]);

  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  // Size: track the stage box, keep the canvas backing store at device resolution.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (w > 0 && h > 0) setSize((p) => (p && p.w === w && p.h === h ? p : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Theme: repaint with the other palette when the in-app theme toggles.
  useEffect(() => {
    const mo = new MutationObserver(() => {
      const dark = isDark();
      if (dark !== st.current.palette.dark) {
        st.current.palette = makePalette(dark);
        st.current.glow = dark ? makeGlow() : null;
        requestPaint();
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [requestPaint]);

  // Push scene/fit into the paint state; the first time, start the rise.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !built || !fit || !size) return;
    const s = st.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) {
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
    }
    const first = !s.scene;
    s.scene = built.scene;
    s.fit = fit;
    s.w = size.w;
    s.h = size.h;
    s.stations = built.stations;
    if (!s.outlines.length) {
      s.outlines = districts
        .map((d, group) => ({ group, ring: (districtOuterRing(d.id) ?? []).map(([lng, lat]) => projectGround(lng, lat)) }))
        .filter((o) => o.ring.length > 2);
    }
    if (!s.glow && s.palette.dark) s.glow = makeGlow();
    s.groundKey = '';
    if (first) {
      s.introStart = performance.now();
      setReady(true);
    }
    requestPaint();
  }, [built, fit, size, districts, requestPaint]);

  // Two separate states, so the readout never changes under a moving pointer:
  //   hover    = preview only: outline on the ground + a tooltip; nothing dims, readout stays put
  //   selected = a click / tap / Enter: other districts dim, the readout and its button follow it
  useEffect(() => {
    if (hover >= 0 || selected >= 0) setTouched(true);
  }, [hover, selected]);
  useEffect(() => {
    const s = st.current;
    s.hoverGroup = hover;
    s.selGroup = selected;
    if (selected >= 0) {
      s.dimGroup = selected;
      s.fTarget = 1;
    } else {
      s.fTarget = 0;
    }
    requestPaint();
  }, [hover, selected, requestPaint]);

  /** District whose real ground outline is under the pointer (stable: regions are large and never overlap). */
  const groupAt = useCallback(
    (clientX: number, clientY: number) => {
      const el = wrapRef.current;
      if (!el || !built || !fit) return -1;
      const r = el.getBoundingClientRect();
      return groupAtGround(st.current.outlines, fit, clientX - r.left, clientY - r.top, (g) => !!built.groups[g]);
    },
    [built, fit]
  );

  const tipRef = useRef<HTMLDivElement>(null);
  const onLabel = (e: React.SyntheticEvent) => !!(e.target as HTMLElement).closest?.('.fw-spikes-label');
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const tip = tipRef.current;
    // Labels handle their own hover; letting the event fall through picked whatever lay beneath them.
    if (onLabel(e)) {
      if (tip) tip.style.opacity = '0';
      return;
    }
    const g = groupAt(e.clientX, e.clientY);
    if (g !== hover) setHover(g);
    const el = wrapRef.current;
    if (tip && el) {
      const r = el.getBoundingClientRect();
      const x = Math.min(r.width - 90, Math.max(90, e.clientX - r.left));
      const y = Math.max(44, e.clientY - r.top);
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      tip.style.opacity = g >= 0 ? '1' : '0';
    }
  };
  const hideTip = () => {
    if (tipRef.current) tipRef.current.style.opacity = '0';
  };
  const onPointerLeave = () => {
    setHover(-1);
    hideTip();
  };
  const onClick = (e: React.MouseEvent) => {
    if (onLabel(e)) return;
    const g = groupAt(e.clientX, e.clientY);
    // Clicking outside the city clears the selection; clicking the selected district again does too.
    setSelected((p) => (g < 0 || p === g ? -1 : g));
  };
  const toggle = (g: number) => setSelected((p) => (p === g ? -1 : g));

  // ---- labels (HTML, so they stay crisp, focusable and translatable) -------
  const labels: LabelPos[] = useMemo(() => {
    if (!built || !fit || !size) return [];
    const placed: { l: number; t: number; w: number; h: number }[] = [];
    const out: LabelPos[] = [];
    // Highest risk first gets its exact spot; others shift sideways before up/down, so a label
    // never jumps to the wrong side of the city.
    const items = built.groups
      .map((g, i) => (g ? { g: i, info: g } : null))
      .filter((x): x is { g: number; info: GroupInfo } => !!x)
      .sort((a, b) => b.info.score - a.info.score);
    for (const { g, info } of items) {
      const w = info.name.length * 7.2 + 46;
      const h = 26;
      const cx = fit.ox + info.ax * fit.scale;
      const cy = fit.oy + info.ay * fit.scale;
      const side = w / 2 + 4;
      const tries: [number, number][] = [
        [0, 0],
        [-side, 0],
        [side, 0],
        [0, 28],
        [-side, 28],
        [side, 28],
        [0, -28],
        [0, 56],
      ];
      let best: { l: number; t: number } | null = null;
      for (const [dx, dy] of tries) {
        const l = Math.min(size.w - w - 4, Math.max(4, cx - w / 2 + dx));
        const t = Math.min(size.h - h - 2, Math.max(2, cy + 4 + dy));
        const hit = placed.some((p) => l < p.l + p.w + 4 && l + w + 4 > p.l && t < p.t + p.h + 2 && t + h + 2 > p.t);
        if (!hit) {
          best = { l, t };
          break;
        }
      }
      if (!best) continue;
      placed.push({ l: best.l, t: best.t, w, h });
      out.push({ g, left: best.l, top: best.t });
    }
    return out;
  }, [built, fit, size]);

  const narrow = (size?.w ?? 0) < 460;
  const shownGroup = selected >= 0 ? selected : built?.topGroup ?? -1;
  const info = built && shownGroup >= 0 ? built.groups[shownGroup] : null;
  const hoverInfo = built && hover >= 0 ? built.groups[hover] : null;
  const pickable = built
    ? built.groups
        .map((gi, g) => (gi ? { g, gi } : null))
        .filter((x): x is { g: number; gi: GroupInfo } => !!x)
        .sort((a, b) => b.gi.score - a.gi.score)
    : [];
  const levelLabel = (lv: RiskLevel) => (isMn ? RISK_LABEL_MN[lv] : RISK_LABEL_EN[lv]);
  const fmt = (n: number) => n.toLocaleString('en-US').replace(/,/g, ' ');

  return (
    <figure className="fw-spikes" aria-labelledby="fw-spikes-cap">
      <div
        ref={wrapRef}
        className={`fw-spikes-stage ${hover >= 0 ? 'is-pointing' : ''}`}
        style={{ aspectRatio: String(SPIKES_ASPECT) }}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onClick={onClick}
      >
        <canvas ref={canvasRef} className="fw-spikes-canvas" aria-hidden="true" />
        {!ready && <div className="fw-spikes-skeleton fw-skeleton" aria-hidden="true" />}
        {ready &&
          built &&
          labels.map(({ g, left, top }) => {
            const gi = built.groups[g];
            if (!gi) return null;
            if (narrow && g !== shownGroup) return null;
            const isSel = g === selected;
            return (
              <button
                key={gi.id}
                type="button"
                className={`fw-spikes-label ${isSel ? 'is-on' : ''} ${g === hover ? 'is-hover' : ''} ${selected >= 0 && !isSel ? 'is-dim' : ''}`}
                style={{ left, top }}
                aria-pressed={isSel}
                aria-label={`${gi.name}: ${isMn ? 'эрсдэл' : 'risk'} ${gi.score}/100, ${levelLabel(gi.level)}`}
                onMouseEnter={() => {
                  hideTip();
                  setHover(g);
                }}
                onMouseLeave={() => setHover(-1)}
                onFocus={() => {
                  hideTip();
                  setHover(g);
                }}
                onBlur={() => setHover(-1)}
                onClick={() => toggle(g)}
              >
                <span>{gi.name}</span>
                <span className="fw-spikes-label-score" style={{ background: RISK_COLORS[gi.level] }}>
                  {gi.score}
                </span>
              </button>
            );
          })}
        {ready && !narrow && (
          <p className={`fw-spikes-coach ${touched ? 'is-gone' : ''}`} aria-hidden="true">
            <MousePointerClick className="w-4 h-4" />
            {isMn ? 'Дүүрэг дээр дарж сонгоно уу' : 'Click a district to select it'}
          </p>
        )}
        <div ref={tipRef} className="fw-spikes-tip" aria-hidden="true">
          {hoverInfo && (
            <>
              <span className="fw-spikes-tip-name">
                {hoverInfo.name}
                <span className="fw-spikes-label-score" style={{ background: RISK_COLORS[hoverInfo.level] }}>
                  {hoverInfo.score}
                </span>
              </span>
              <span className="fw-spikes-tip-hint">
                {hover === selected
                  ? isMn
                    ? 'Сонгогдсон. Дахин дарвал болино'
                    : 'Selected. Click again to clear'
                  : isMn
                    ? 'Дарж сонгох'
                    : 'Click to select'}
              </span>
            </>
          )}
        </div>
      </div>

      {narrow && pickable.length > 0 && (
        <div className="fw-spikes-chips" role="group" aria-label={isMn ? 'Дүүрэг сонгох' : 'Choose a district'}>
          {pickable.map(({ g, gi }) => (
            <button key={gi.id} type="button" className="fw-spikes-chip-btn" aria-pressed={g === selected} onClick={() => toggle(g)}>
              <span>{gi.name}</span>
              <span className="fw-spikes-label-score" style={{ background: RISK_COLORS[gi.level] }}>
                {gi.score}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="fw-spikes-readout" aria-live="polite">
        {info ? (
          <>
            <div className="min-w-0">
              <p className="fw-spikes-kicker">
                {selected >= 0 ? (
                  <>
                    {isMn ? 'Сонгосон дүүрэг' : 'Selected district'}
                    <button type="button" className="fw-spikes-clear" onClick={() => setSelected(-1)}>
                      {isMn ? 'Бүх хотыг харах' : 'Show the whole city'}
                    </button>
                  </>
                ) : isMn ? (
                  'Өнөөдөр хамгийн өндөр эрсдэлтэй'
                ) : (
                  'Highest risk today'
                )}
              </p>
              <p className="fw-spikes-name">
                <span className="truncate">{info.name}</span>
                <span className="fw-spikes-score fw-num" style={{ color: RISK_COLORS[info.level] }}>
                  {info.score}
                  <span className="fw-muted">/100</span>
                </span>
                <span className="fw-spikes-chip" style={{ background: RISK_COLORS[info.level] }}>
                  {levelLabel(info.level)}
                </span>
              </p>
              <p className="fw-spikes-meta fw-num">
                {isMn
                  ? `${fmt(info.buildings)} барилга, ${info.stations} гал унтраах анги`
                  : `${fmt(info.buildings)} buildings, ${info.stations} fire station${info.stations === 1 ? '' : 's'}`}
              </p>
            </div>
            <button type="button" className="fw-btn fw-btn--outline !rounded-full !min-h-11 !px-4 shrink-0" onClick={() => onOpenDistrict(info.id)}>
              <MapIcon className="w-4 h-4" aria-hidden="true" />
              {isMn ? 'Газрын зураг дээр' : 'Show on map'}
            </button>
          </>
        ) : (
          <p className="fw-spikes-kicker">{isMn ? 'Хотын зураг ачаалж байна…' : 'Loading the city…'}</p>
        )}
      </div>

      <figcaption id="fw-spikes-cap" className="fw-spikes-legend">
        <span className="fw-spikes-key">
          <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
            <path d="M1 15 6 1v15Z" fill="currentColor" opacity=".55" />
            <path d="M6 1 11 15H6Z" fill="currentColor" />
          </svg>
          {isMn ? 'Өндөр нь барилгын тоо' : 'Height: buildings'}
          <span className={BADGE_STYLE.REAL.cls}>{isMn ? BADGE_STYLE.REAL.mn : BADGE_STYLE.REAL.en}</span>
        </span>
        <span className="fw-spikes-key">
          <span className="fw-spikes-swatches" aria-hidden="true">
            {LEVELS.map((lv) => (
              <i key={lv} style={{ background: RISK_COLORS[lv] }} />
            ))}
          </span>
          {isMn ? 'Өнгө нь өнөөдрийн эрсдэл' : 'Colour: today’s risk'}
          <span className={BADGE_STYLE.MODELLED.cls}>{isMn ? BADGE_STYLE.MODELLED.mn : BADGE_STYLE.MODELLED.en}</span>
        </span>
        <span className="fw-spikes-key">
          <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
            <ellipse cx="6" cy="14" rx="4.5" ry="1.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <path d="M6 14V4" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="6" cy="3.5" r="2.2" fill="currentColor" />
          </svg>
          {isMn ? 'Гал унтраах анги' : 'Fire station'}
        </span>
      </figcaption>
    </figure>
  );
};

/** Soft ember glow sprite, drawn once (cheaper than shadowBlur on every spike). */
function makeGlow(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,140,70,0.95)');
    grad.addColorStop(0.35, 'rgba(255,80,40,0.45)');
    grad.addColorStop(1, 'rgba(255,60,30,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  }
  return c;
}

/** District outlines on the ground plane, faded out towards the edges; the hovered / selected district gets a crisp outline. */
function renderGround(
  s: {
    w: number;
    h: number;
    fit: Fit | null;
    outlines: { group: number; ring: [number, number][] }[];
    palette: Palette;
    hoverGroup: number;
    selGroup: number;
    scene: SpikeScene | null;
  },
  dpr: number
): HTMLCanvasElement | null {
  if (!s.fit || !s.scene) return null;
  const c = document.createElement('canvas');
  c.width = Math.round(s.w * dpr);
  c.height = Math.round(s.h * dpr);
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { scale, ox, oy } = s.fit;
  const trace = (ring: [number, number][]) => {
    g.beginPath();
    ring.forEach(([x, y], i) => (i ? g.lineTo(ox + x * scale, oy + y * scale) : g.moveTo(ox + x * scale, oy + y * scale)));
    g.closePath();
  };
  g.lineJoin = 'round';
  for (const o of s.outlines) {
    if (o.group !== s.selGroup && o.group !== s.hoverGroup) continue;
    trace(o.ring);
    g.fillStyle = s.palette.wash;
    g.fill();
  }
  g.strokeStyle = s.palette.ground;
  g.lineWidth = 1;
  for (const o of s.outlines) {
    trace(o.ring);
    g.stroke();
  }
  // Focus outline: lighter for a hover preview, solid for the selection.
  const focusRings: [number, number, number][] = [
    [s.hoverGroup, 0.55, 1.5],
    [s.selGroup, 0.95, 2],
  ];
  for (const [grp, alpha, width] of focusRings) {
    const o = grp >= 0 ? s.outlines.find((x) => x.group === grp) : undefined;
    if (!o) continue;
    trace(o.ring);
    g.globalAlpha = alpha;
    g.strokeStyle = s.palette.focus;
    g.lineWidth = width;
    g.stroke();
    g.globalAlpha = 1;
  }
  // Fade to nothing towards the edges so the outlines never end on a hard crop.
  const cx = ox;
  const cy = oy;
  const R = Math.max(s.w, s.h) * 0.5;
  g.globalCompositeOperation = 'destination-in';
  g.save();
  g.translate(cx, cy);
  g.scale(1, PROJ.tilt * 1.15);
  const grad = g.createRadialGradient(0, 0, R * 0.25, 0, 0, R);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(-R * 3, -R * 6, R * 6, R * 12);
  g.restore();
  return c;
}

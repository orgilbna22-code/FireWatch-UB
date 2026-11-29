import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language, ViewMode, KhorooData } from '../../types';
import { UB_DISTRICTS, UB_FIRE_STATIONS, UB_KHOROOS } from '../../data/ubGeoData';
import { OSM_POIS_META } from '../../data/geo/index.ts';
import { useLiveWeather } from '../../hooks/liveWeather';
import { useFireRiskState } from '../../hooks/useFireRiskState';
import { usePersistentState, usePrefersReducedMotion } from '../../hooks/usePersistentState';
import { formatUbStamp } from '../../utils/ubTime';
import { haversineKm, pointInRing, ringBBox, type LngLat } from '../../utils/geo';
import { useMapLibre, TERRAIN_SOURCE_ID } from './core/useMapLibre';
import { BASEMAPS, CUSTOM_STYLE_BASE, UB_CENTER_LNGLAT, type BasemapId } from './mapTheme';
import { MapAttribution } from './controls/MapAttribution';
import { useMapOverlays, getKhorooCells } from './hooks/useMapOverlays';
import { useMapInteractions } from './hooks/useMapInteractions';
import { useTimeReplay } from './hooks/useTimeReplay';
import { useResponsePlan, type ResponsePoint, type ResponsePointKind } from './hooks/useResponsePlan';
import { useResponseRoute } from './layers/responseRoute';
import { MapToolbar } from './controls/MapToolbar';
import { LayerPanel } from './controls/LayerPanel';
import { MapLegend } from './controls/MapLegend';
import { TimeSlider } from './controls/TimeSlider';
import { ViewControls } from './controls/ViewControls';
import { StatusBanner, WeatherChip, WelcomeCard } from './controls/MapOverlays';
import { AreaPanel } from './panels/AreaPanel';
import { RiskTable } from './panels/RiskTable';
import { TacticalHud } from './tactical/TacticalHud';
import { useTacticalScenario } from './tactical/useTacticalScenario';
import type { CatalogId } from './layers/catalog';
import type { SearchHit } from './controls/MapSearch';
import type { TourAction } from '../tour/tourSteps';

interface RiskMapProps {
  language: Language;
  viewMode: ViewMode;
  selectedDistrictId?: string | null;
  onSelectDistrict?: (districtId: string) => void;
  onNavigateToDetail?: (districtId: string) => void;
  /** Guided-presentation command (changes `seq` to trigger). */
  tourAction?: { seq: number; action: TourAction } | null;
}

const DEFAULT_LAYERS: Partial<Record<CatalogId, boolean>> = { khoroo: true, district: true, stations: true };
const BASE_KHOROO = new Map(UB_KHOROOS.map((k) => [k.id, k]));
const isBasemap = (v: unknown): v is BasemapId => BASEMAPS.some((b) => b.id === v);

export const RiskMap: React.FC<RiskMapProps> = ({ language, viewMode, selectedDistrictId, onSelectDistrict, onNavigateToDetail, tourAction }) => {
  const isMn = language === 'mn';
  const live = useLiveWeather();
  const fire = useFireRiskState();
  const reducedMotion = usePrefersReducedMotion();

  const [basemap, setBasemap] = usePersistentState<BasemapId>('fw_basemap_v2', 'tactical', isBasemap);
  const [visible, setVisible] = usePersistentState<Partial<Record<CatalogId, boolean>>>('fw_layers_v2', DEFAULT_LAYERS);
  const [welcomeSeen, setWelcomeSeen] = usePersistentState('fw_map_welcome_v2', false);
  const [is3D, setIs3D] = useState(false);
  const [panel, setPanel] = useState<'none' | 'layers' | 'time' | 'table'>('none');
  const [districtId, setDistrictId] = useState<string | null>(null);
  const [khorooId, setKhorooId] = useState<string | null>(null);
  const [tacticalId, setTacticalId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Exact point (GPS fix or map click) for the response card; applies only while that area stays selected. */
  const [pointOverride, setPointOverride] = useState<{ p: LngLat; kind: ResponsePointKind; forId: string } | null>(null);
  const [bearing, setBearing] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const searchFocus = () => containerRef.current?.parentElement?.querySelector<HTMLInputElement>('input[role="combobox"]')?.focus();

  const { map, styleRevision, error } = useMapLibre(containerRef, { basemap, center: [106.93, 47.93], zoom: 10.6 });
  const dark = BASEMAPS.find((b) => b.id === basemap)?.dark ?? true;
  const time = useTimeReplay(live.hourly);

  const districtById = useMemo(() => new Map(fire.districts.map((d) => [d.id, d])), [fire.districts]);
  const khorooById = useMemo(() => new Map(fire.khoroos.map((k) => [k.id, k])), [fire.khoroos]);
  const district = districtId ? districtById.get(districtId) ?? null : null;
  const khoroo = khorooId ? khorooById.get(khorooId) ?? null : null;
  const tacticalKhoroo = tacticalId ? khorooById.get(tacticalId) ?? null : null;

  const overlays = useMapOverlays({
    map,
    styleRevision,
    dark,
    isMn,
    districts: fire.districts,
    khoroos: fire.khoroos,
    scoreOverride: time.scoreOverride,
    weatherByDistrict: live.districts,
    hourAt: time.hourAt,
    visible,
    is3D,
    reducedMotion,
    selectedKhorooId: khorooId,
    tactical: Boolean(tacticalId),
  });

  /* ---------------- camera helpers ---------------- */
  const padding = useCallback(() => {
    const desktop = window.innerWidth >= 1024;
    return desktop
      ? { top: 90, left: 60, right: 440, bottom: 60 }
      : { top: 130, left: 24, right: 24, bottom: Math.round(window.innerHeight * 0.46) };
  }, []);

  const flyToKhoroo = useCallback(
    (k: KhorooData) => {
      if (!map) return;
      const ring = getKhorooCells().get(k.id);
      const bbox = ring ? ringBBox(ring) : null;
      // Outer khoroos have huge (mostly empty) cells — centre on the settlement instead.
      const small = bbox ? haversineKm([bbox[0], bbox[1]], [bbox[2], bbox[3]]) < 7 : false;
      if (bbox && small) {
        const [w, s, e, n] = bbox;
        map.fitBounds(
          [
            [w, s],
            [e, n],
          ],
          { padding: padding(), maxZoom: 14.6, duration: reducedMotion ? 0 : 1200 }
        );
      } else {
        map.flyTo({ center: [k.center[1], k.center[0]], zoom: 13.6, padding: padding(), duration: reducedMotion ? 0 : 1200 });
      }
    },
    [map, padding, reducedMotion]
  );

  const selectKhoroo = useCallback(
    (id: string | null) => {
      if (!id) {
        setKhorooId(null);
        return;
      }
      const k = khorooById.get(id);
      if (!k) return;
      setDistrictId(k.districtId);
      setKhorooId(k.id);
      onSelectDistrict?.(k.districtId);
      flyToKhoroo(k);
    },
    [khorooById, flyToKhoroo, onSelectDistrict]
  );

  const selectDistrict = useCallback(
    (id: string) => {
      const d = districtById.get(id);
      if (!d || !map) return;
      setDistrictId(id);
      setKhorooId(null);
      onSelectDistrict?.(id);
      map.flyTo({ center: [d.center[1], d.center[0]], zoom: 12, duration: reducedMotion ? 0 : 1100, padding: padding() });
    },
    [districtById, map, onSelectDistrict, reducedMotion, padding]
  );

  // External district focus (e.g. "show on map" from another page).
  const lastExternal = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    if (lastExternal.current === undefined) {
      lastExternal.current = selectedDistrictId;
      if (!selectedDistrictId) return;
    } else if (lastExternal.current === selectedDistrictId) return;
    lastExternal.current = selectedDistrictId;
    if (selectedDistrictId && selectedDistrictId !== districtId) selectDistrict(selectedDistrictId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDistrictId, map, styleRevision]);

  useMapInteractions({
    map,
    styleRevision,
    isMn,
    enabled: !tacticalId,
    khorooById,
    districtById,
    scoreOverride: time.scoreOverride,
    tooltipRef,
    onSelectKhoroo: (id, at) => {
      if (at) setPointOverride({ p: at, kind: 'click', forId: id });
      selectKhoroo(id);
    },
    onSelectDistrict: selectDistrict,
  });

  // Shareable deep link: #map/<khoroo-id>
  useEffect(() => {
    const target = khorooId ? `#map/${khorooId}` : '#map';
    if (window.location.hash !== target && window.location.hash.startsWith('#map')) window.history.replaceState(null, '', target);
  }, [khorooId]);

  // Track bearing for the compass (cheap; rotate events are rAF-batched by MapLibre).
  useEffect(() => {
    if (!map) return;
    const on = () => setBearing(map.getBearing());
    map.on('rotateend', on);
    return () => {
      map.off('rotateend', on);
    };
  }, [map]);

  /* ---------------- 3D mode: pitch + terrain ---------------- */
  useEffect(() => {
    if (!map || styleRevision === 0) return;
    const want3D = is3D || Boolean(tacticalId);
    try {
      // Terrain re-compiles every layer's shader and renders all 2D layers to textures each frame
      // (measured: ~5 s of shader linking on entering 3D). It is therefore opt-in and off in the tactical scene.
      const wantTerrain = want3D && Boolean(visible.terrain) && !tacticalId;
      if (wantTerrain && map.getSource(TERRAIN_SOURCE_ID)) {
        map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: 1.3 });
      } else {
        map.setTerrain(null);
      }
      if (want3D) {
        map.setSky({
          'sky-color': dark ? '#0b1430' : '#bcd3f5',
          'horizon-color': dark ? '#2a1d3a' : '#f3e7d6',
          'fog-color': dark ? '#0b1020' : '#e8eef7',
          'sky-horizon-blend': 0.6,
          'horizon-fog-blend': 0.6,
          'fog-ground-blend': 0.25,
        });
      }
    } catch {
      /* terrain unavailable (offline) — 3D still works with flat ground */
    }
    if (!tacticalId) {
      const pitch = want3D ? 58 : 0;
      const bearing = want3D ? map.getBearing() || -18 : 0;
      // Skip no-op animations (e.g. on first load) so tiles start loading immediately.
      if (Math.abs(map.getPitch() - pitch) > 0.5 || Math.abs(map.getBearing() - bearing) > 0.5) {
        map.easeTo({ pitch, bearing, duration: reducedMotion ? 0 : 900 });
      }
    }
  }, [map, styleRevision, is3D, tacticalId, dark, reducedMotion, visible.terrain]);

  /* ---------------- tactical scenario ---------------- */
  // Ignite in the most ger-dense REAL OSM cell of the khoroo (the khoroo centre can fall in a gap).
  const tacticalTarget = useMemo<LngLat | null>(() => {
    if (!tacticalKhoroo) return null;
    const { grid, owners } = overlays;
    const idx = UB_KHOROOS.findIndex((k) => k.id === tacticalKhoroo.id);
    if (grid && owners && idx >= 0) {
      let best = -1;
      let bestScore = 0;
      grid.cells.forEach(([, , ger, all], i) => {
        if (owners[i] !== idx) return;
        const score = ger * 3 + all;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      });
      if (best >= 0) {
        const [r, c] = grid.cells[best];
        return [grid.grid.west + (c + 0.5) * grid.grid.dLng, grid.grid.south + (r + 0.5) * grid.grid.dLat];
      }
    }
    return [tacticalKhoroo.center[1], tacticalKhoroo.center[0]];
  }, [tacticalKhoroo, overlays]);
  const tw = tacticalKhoroo ? live.districts[tacticalKhoroo.districtId] : undefined;
  const tacticalWind = useMemo(
    () => ({ speedKmh: tw?.windSpeedKmh ?? live.windSpeedKmh ?? 12, fromDeg: tw?.windDirectionDeg ?? live.windDirectionDeg ?? 315, live: Boolean(tw?.isLive ?? live.isLive) }),
    [tw, live.windSpeedKmh, live.windDirectionDeg, live.isLive]
  );
  const tactical = useTacticalScenario({ map, styleRevision, target: tacticalTarget, wind: tacticalWind, stations: UB_FIRE_STATIONS, reducedMotion, isMn });

  /* ---------------- guided presentation ---------------- */
  const autoPlayRef = useRef(false);
  const topKhorooIn = useCallback(
    (districtIdArg: string) =>
      [...fire.khoroos]
        .filter((k) => k.districtId === districtIdArg)
        .sort(
          (a, b) =>
            b.riskScore * Math.log1p(b.osmGerCount ?? 0) - a.riskScore * Math.log1p(a.osmGerCount ?? 0)
        )[0],
    [fire.khoroos]
  );
  const lastTourSeq = useRef(0);
  useEffect(() => {
    if (!tourAction || !map || styleRevision === 0 || tourAction.seq === lastTourSeq.current) return;
    lastTourSeq.current = tourAction.seq;
    const a = tourAction.action;
    setWelcomeSeen(true);
    if (a.type === 'overview') {
      setTacticalId(null);
      setDistrictId(null);
      setKhorooId(null);
      setPanel('none');
      time.setPlaying(false);
      time.setMode('now');
      map.flyTo({ center: [106.93, 47.93], zoom: 10.8, pitch: 0, bearing: 0, duration: reducedMotion ? 0 : 1600 });
    } else if (a.type === 'selectTop') {
      const k = topKhorooIn(a.districtId);
      if (k) selectKhoroo(k.id);
    } else if (a.type === 'time') {
      setPanel('time');
      time.setMode('hours');
      time.setPlaying(true);
    } else if (a.type === 'tactical') {
      time.setPlaying(false);
      time.setMode('now');
      setPanel('none');
      const k = (khorooId && khorooById.get(khorooId)) || topKhorooIn(a.districtId);
      if (k) {
        autoPlayRef.current = true;
        setTacticalId(k.id);
      }
    } else if (a.type === 'selectKhoroo') {
      setPanel('none');
      setTacticalId(null);
      selectKhoroo(a.id);
    } else if (a.type === 'locate') {
      locate();
    } else if (a.type === 'flyover') {
      // Cinematic sweep over the city for the presentation (no terrain → no shader recompiles).
      setTacticalId(null);
      setDistrictId(null);
      setKhorooId(null);
      setPanel('none');
      if (reducedMotion) {
        map.jumpTo({ center: [106.93, 47.93], zoom: 11.2, pitch: 45, bearing: -20 });
      } else {
        map.flyTo({ center: [106.86, 47.91], zoom: 11.6, pitch: 55, bearing: -35, duration: 3200, essential: true });
        map.once('moveend', () => map.easeTo({ center: [106.99, 47.93], bearing: 20, zoom: 11.3, duration: 7000, easing: (t) => t }));
      }
    } else if (a.type === 'exit') {
      time.setPlaying(false);
      setTacticalId(null);
      setPanel('none');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourAction, map, styleRevision]);

  const exitTactical = () => {
    tactical.pause();
    setTacticalId(null);
    if (khoroo) flyToKhoroo(khoroo);
  };

  // Presentation: start the simulation (and a slow orbit) as soon as buildings are loaded.
  useEffect(() => {
    if (!autoPlayRef.current || tactical.state.phase !== 'ready') return;
    autoPlayRef.current = false;
    tactical.play();
    if (!reducedMotion) {
      const t = window.setTimeout(() => tactical.toggleOrbit(), 2500);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tactical.state.phase]);

  /* ---------------- geolocation (citizen flow) ---------------- */
  const locate = () => {
    setWelcomeSeen(true);
    if (!navigator.geolocation) {
      setNotice(isMn ? 'Таны хөтөч байршил дэмжихгүй байна. Хороогоо хайж олно уу.' : 'Geolocation unsupported — please search instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p: LngLat = [pos.coords.longitude, pos.coords.latitude];
        const hit = [...getKhorooCells()].find(([, ring]) => pointInRing(p, ring));
        if (!hit) {
          setNotice(isMn ? 'Та Улаанбаатарын хилээс гадна байна. Хороогоо хайж олно уу.' : 'You appear to be outside Ulaanbaatar — please search instead.');
          map?.flyTo({ center: UB_CENTER_LNGLAT, zoom: 10.6 });
          return;
        }
        setPointOverride({ p, kind: 'gps', forId: hit[0] });
        selectKhoroo(hit[0]);
      },
      () => {
        setLocating(false);
        setNotice(isMn ? 'Байршлын зөвшөөрөл олгогдсонгүй. Хороогоо хайж олно уу.' : 'Location permission denied — please search instead.');
      },
      { timeout: 9000, maximumAge: 120000 }
    );
  };

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const onPick = (hit: SearchHit) => {
    setWelcomeSeen(true);
    if (hit.type === 'district') selectDistrict(hit.id);
    else selectKhoroo(hit.id);
  };

  const activeLayerCount = Object.values(visible).filter(Boolean).length;
  const stamps = {
    osm: formatUbStamp(OSM_POIS_META.fetchedAt),
    weather: live.fetchedAtMs ? `Open-Meteo · ${formatUbStamp(live.fetchedAtMs)}` : 'Open-Meteo · —',
    computed: `${isMn ? 'Тооцсон' : 'Computed'} · ${formatUbStamp(Date.now(), false)}`,
  };
  const districtKhoroos = useMemo(
    () => (district ? fire.khoroos.filter((k) => k.districtId === district.id).sort((a, b) => b.riskScore - a.riskScore) : []),
    [district, fire.khoroos]
  );
  const showPanel = Boolean(district) && !tacticalId;
  // Opening an area = real engagement (gates the install prompt).
  useEffect(() => {
    if (district) window.dispatchEvent(new Event('fw-engaged'));
  }, [district]);

  /* ---------------- response distances (P0) ---------------- */
  const respPoint = useMemo<ResponsePoint | null>(() => {
    if (!district || tacticalId) return null;
    const forId = khoroo?.id ?? district.id;
    if (pointOverride && pointOverride.forId === forId) return { p: pointOverride.p, kind: pointOverride.kind };
    if (khoroo) return { p: [khoroo.center[1], khoroo.center[0]], kind: 'khoroo' };
    return { p: [district.center[1], district.center[0]], kind: 'district' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [district?.id, khoroo?.id, pointOverride, tacticalId]);
  const response = useResponsePlan(respPoint, khoroo?.roadAccessibility ?? null, isMn);
  useResponseRoute(map, styleRevision, respPoint?.p ?? null, response?.route ?? null, response?.stationPt ?? null, reducedMotion, !showPanel);
  const focusRoute = () => {
    const r = response?.route;
    if (!map || !r || !respPoint) return;
    const pts = [...r.line, respPoint.p];
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    map.fitBounds(
      [
        [Math.min(...xs), Math.min(...ys)],
        [Math.max(...xs), Math.max(...ys)],
      ],
      { padding: padding(), maxZoom: 15, duration: reducedMotion ? 0 : 1100 }
    );
  };

  return (
    <div className="relative w-full h-[calc(100dvh-54px-64px)] lg:h-[calc(100dvh-65px)] overflow-hidden bg-[#0b1020] select-none" data-testid="risk-map">
      <h1 className="sr-only">{isMn ? 'Улаанбаатарын галын эрсдэлийн газрын зураг' : 'Ulaanbaatar fire-risk map'}</h1>
      {/* MapLibre's CSS forces position:relative on its container, so size it via a wrapper. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="w-full h-full" aria-label={isMn ? 'Улаанбаатарын галын эрсдэлийн газрын зураг' : 'Ulaanbaatar fire-risk map'} role="region" />
      </div>
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute left-0 top-0 z-[25] fw-panel fw-panel-solid px-2.5 py-1.5 text-xs flex items-center gap-2 opacity-0 transition-opacity duration-100"
        aria-hidden="true"
      />

      {!CUSTOM_STYLE_BASE && <MapAttribution basemap={basemap} terrain={Boolean(visible.terrain || visible.hillshade)} isMn={isMn} />}

      {/* While the map engine streams in (lazy chunk): a calm placeholder instead of a blank area. */}
      {!map && !error && (
        <div className="absolute inset-0 z-[1] grid place-items-center pointer-events-none fw-map-loading" role="status" aria-live="polite">
          <span className="fw-panel fw-panel-solid px-3.5 py-2 text-xs font-semibold fw-text-2 flex items-center gap-2">
            <span className="fw-live-dot" aria-hidden="true" />
            {isMn ? 'Газрын зураг ачаалж байна…' : 'Loading the map…'}
          </span>
        </div>
      )}

      {error === 'webgl' && (
        <div className="absolute inset-0 z-[30] grid place-items-center p-6">
          <div className="fw-panel fw-panel-solid p-5 max-w-md text-center space-y-3">
            <h2 className="font-bold fw-text">{isMn ? 'Газрын зураг энэ төхөөрөмж дээр ажиллахгүй байна' : 'The map cannot run on this device'}</h2>
            <p className="text-sm fw-text-2">
              {isMn ? 'WebGL дэмжлэг алга. Эрсдэлийг хүснэгтээр харах боломжтой.' : 'WebGL is not available. You can still browse risk as a table.'}
            </p>
            <button type="button" className="fw-btn fw-btn--primary" onClick={() => setPanel('table')}>
              {isMn ? 'Хүснэгтээр харах' : 'Open table'}
            </button>
          </div>
        </div>
      )}

      {/* top-left: toolbar + popovers */}
      <div className={`absolute z-[30] top-3 left-3 right-3 ${showPanel ? 'lg:right-[424px]' : ''} flex flex-col items-start gap-2 pointer-events-none`}>
        <div className="pointer-events-auto w-full lg:w-auto">
          <MapToolbar
            isMn={isMn}
            districts={fire.districts}
            khoroos={fire.khoroos}
            onPick={onPick}
            basemap={basemap}
            onBasemap={setBasemap}
            layersOpen={panel === 'layers'}
            onLayers={() => setPanel((p) => (p === 'layers' ? 'none' : 'layers'))}
            activeLayerCount={activeLayerCount}
            timeOpen={panel === 'time'}
            onTime={() => setPanel((p) => (p === 'time' ? 'none' : 'time'))}
            tableOpen={panel === 'table'}
            onTable={() => setPanel((p) => (p === 'table' ? 'none' : 'table'))}
            weatherChip={<WeatherChip isMn={isMn} live={live} cityAvg={fire.cityAverageRisk} />}
          />
        </div>
        {error === 'basemap' && (
          <div className="pointer-events-auto">
            <StatusBanner tone="warn" isMn={isMn}>
              {isMn
                ? 'Суурь зураг ачаалагдсангүй (сүлжээ). Эрсдэлийн давхаргууд офлайн ажилласаар байна.'
                : 'Basemap unavailable (network). Risk layers keep working offline.'}
            </StatusBanner>
          </div>
        )}
        {notice && (
          <div className="pointer-events-auto">
            <StatusBanner tone="info" isMn={isMn} onClose={() => setNotice(null)}>
              {notice}
            </StatusBanner>
          </div>
        )}
        {panel === 'layers' && (
          <div className="pointer-events-auto">
            <LayerPanel
              isMn={isMn}
              visible={visible}
              onToggle={(id, on) => setVisible((v) => ({ ...v, [id]: on }))}
              stamps={stamps}
              is3D={is3D || Boolean(tacticalId)}
              firmsConfigured={overlays.firmsConfigured}
              onClose={() => setPanel('none')}
            />
          </div>
        )}
        {panel === 'time' && (
          <div className="pointer-events-auto w-full max-w-[560px]">
            <TimeSlider
              isMn={isMn}
              mode={time.mode}
              onMode={time.setMode}
              value={time.value}
              onValue={time.setValue}
              hourLabels={time.hourLabels}
              series={time.series}
              playing={time.playing}
              onPlaying={time.setPlaying}
              onClose={() => {
                time.setPlaying(false);
                time.setMode('now');
                setPanel('none');
              }}
            />
          </div>
        )}
        {panel === 'table' && (
          <div className="pointer-events-auto">
            <RiskTable
              isMn={isMn}
              districts={fire.districts}
              khoroos={fire.khoroos}
              scoreOverride={time.scoreOverride}
              onSelect={(k) => {
                setPanel('none');
                selectKhoroo(k.id);
              }}
              onClose={() => setPanel('none')}
            />
          </div>
        )}
        {!welcomeSeen && panel === 'none' && !district && !tacticalId && (
          <div className="pointer-events-auto">
            <WelcomeCard
              isMn={isMn}
              onLocate={locate}
              onSearch={() => {
                setWelcomeSeen(true);
                searchFocus();
              }}
              onTable={() => {
                setWelcomeSeen(true);
                setPanel('table');
              }}
              onDismiss={() => setWelcomeSeen(true)}
            />
          </div>
        )}
        {tacticalKhoroo && (
          <div className="pointer-events-auto">
            <TacticalHud
              isMn={isMn}
              title={`${districtById.get(tacticalKhoroo.districtId)?.[isMn ? 'nameMn' : 'nameEn'] ?? ''} · ${
                isMn ? `${tacticalKhoroo.khorooNumber}-р хороо` : `Khoroo ${tacticalKhoroo.khorooNumber}`
              }`}
              state={tactical.state}
              wind={tacticalWind}
              speed={tactical.speed}
              onSpeed={tactical.setSpeed}
              onPlay={tactical.play}
              onPause={tactical.pause}
              onReset={tactical.reset}
              onCamera={tactical.camera}
              onOrbit={tactical.toggleOrbit}
              onExit={exitTactical}
              reducedMotion={reducedMotion}
            />
          </div>
        )}
      </div>

      {/* right: camera controls */}
      <div className={`absolute z-[20] right-3 ${showPanel ? 'top-[140px] lg:right-[424px]' : 'top-[84px] lg:top-24'} transition-[right] duration-300`}>
        <ViewControls
          isMn={isMn}
          map={map}
          is3D={is3D || Boolean(tacticalId)}
          onToggle3D={() => setIs3D((v) => !v)}
          bearing={bearing}
          onLocate={locate}
          locating={locating}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* bottom-left: legend */}
      {!tacticalId && (
        <div className={`absolute z-[15] left-3 bottom-8 ${showPanel ? 'hidden lg:block' : ''}`}>
          <MapLegend isMn={isMn} visible={visible} />
        </div>
      )}

      {showPanel && district && (
        <AreaPanel
          language={language}
          viewMode={viewMode}
          district={district}
          khoroo={khoroo}
          baseKhoroo={khoroo ? BASE_KHOROO.get(khoroo.id) ?? null : null}
          districtKhoroos={districtKhoroos}
          weather={live.districts[district.id] ?? null}
          weatherLive={live.status === 'live'}
          hourly={live.hourly[district.id] ?? []}
          cityAverage={fire.cityAverageRisk}
          threeAxis={(khoroo ? fire.khorooThreeAxis.get(khoroo.id) : fire.districtThreeAxis.get(district.id)) ?? null}
          onSelectKhoroo={(k) => (k ? selectKhoroo(k.id) : setKhorooId(null))}
          onClose={() => {
            setDistrictId(null);
            setKhorooId(null);
          }}
          onOpenTactical={(k) => {
            setPanel('none');
            setTacticalId(k.id);
          }}
          onNavigateToDetail={onNavigateToDetail}
          response={response}
          onFocusRoute={focusRoute}
        />
      )}
    </div>
  );
};

import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MLMap, MapGeoJSONFeature, Marker } from 'maplibre-gl';
import { maplibre } from '../core/maplibreLoader';
import type { Feature, Polygon } from 'geojson';
import type { FireStation } from '../../../types';
import { haversineKm, ringAreaKm2, ringCentroid, type LngLat } from '../../../utils/geo';
import { BurnState, FireSpreadSim, type SimBuilding, type SpreadSnapshot } from './fireSpread';
import { nearestStations, routeFromStation, type DispatchRoute } from './routing';
import { plumeShells } from './plume';
import { EMPTY_FC } from '../core/mapData';
import { pointAlong } from '../../../utils/response';
import { LABEL_FONT_BOLD } from '../mapTheme';

const SRC_SIM = 'fw-tac-sim';
const SRC_EMBER = 'fw-tac-embers';
const SRC_PLUME = 'fw-tac-plume';
const SRC_ROUTE = 'fw-tac-route';
const LAYERS = ['fw-tac-route-glow', 'fw-tac-route', 'fw-tac-route-ends', 'fw-tac-route-label', 'fw-tac-plume', 'fw-tac-embers', 'fw-tac-sim'];
const SOURCES = [SRC_SIM, SRC_EMBER, SRC_PLUME, SRC_ROUTE];

export type CameraPreset = 'top' | 'oblique' | 'street';

export interface TacticalState {
  phase: 'idle' | 'loading' | 'ready' | 'running' | 'paused' | 'nodata';
  buildings: number;
  snapshot: SpreadSnapshot | null;
  route: DispatchRoute | null;
  orbiting: boolean;
}

interface Args {
  map: MLMap | null;
  styleRevision: number;
  target: LngLat | null;
  wind: { speedKmh: number; fromDeg: number };
  stations: FireStation[];
  reducedMotion: boolean;
  isMn?: boolean;
}

function addLayers(map: MLMap) {
  for (const id of SOURCES) {
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: EMPTY_FC });
  }
  // Ember glow as a blurred CIRCLE layer: the circle shader is already compiled by the
  // base map, whereas a heatmap layer would compile a new program + framebuffer
  // (measured: shader linking was the main cause of the 3D-scenario freeze).
  if (!map.getLayer('fw-tac-embers'))
    map.addLayer({
      id: 'fw-tac-embers',
      type: 'circle',
      source: SRC_EMBER,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 46],
        'circle-color': '#ff7a1a',
        'circle-opacity': 0.55,
        'circle-blur': 1,
        'circle-pitch-alignment': 'map',
      },
    });
  if (!map.getLayer('fw-tac-sim'))
    map.addLayer({
      id: 'fw-tac-sim',
      type: 'fill-extrusion',
      source: SRC_SIM,
      paint: {
        'fill-extrusion-color': [
          'match',
          ['coalesce', ['feature-state', 'b'], 0],
          1,
          '#ff5a1f',
          2,
          '#2a2626',
          ['interpolate', ['linear'], ['get', 'h'], 0, '#3a4670', 30, '#6d80c8'],
        ],
        'fill-extrusion-height': [
          'case',
          ['==', ['coalesce', ['feature-state', 'b'], 0], 2],
          ['*', ['get', 'h'], 0.35],
          ['get', 'h'],
        ],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.96,
      },
    });
  if (!map.getLayer('fw-tac-plume'))
    map.addLayer({
      id: 'fw-tac-plume',
      type: 'fill-extrusion',
      source: SRC_PLUME,
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'density'], 0.18, '#aab2c4', 0.4, '#6f7789'],
        'fill-extrusion-base': ['*', ['get', 'density'], 60],
        'fill-extrusion-height': ['+', 70, ['*', ['get', 'density'], 260]],
        'fill-extrusion-opacity': 0.22,
      },
    });
  if (!map.getLayer('fw-tac-route-glow'))
    map.addLayer({
      id: 'fw-tac-route-glow',
      type: 'line',
      source: SRC_ROUTE,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#38bdf8', 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 },
    });
  if (!map.getLayer('fw-tac-route'))
    map.addLayer({
      id: 'fw-tac-route',
      type: 'line',
      source: SRC_ROUTE,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#7dd3fc', 'line-width': 4, 'line-dasharray': [2, 1.5] },
    });
  if (!map.getLayer('fw-tac-route-ends'))
    map.addLayer({
      id: 'fw-tac-route-ends',
      type: 'circle',
      source: SRC_ROUTE,
      filter: ['==', ['get', 'role'], 'station'],
      paint: { 'circle-radius': 7, 'circle-color': '#14b8a6', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5, 'circle-pitch-alignment': 'map' },
    });
  // Distance read-out ON the route (screen-aligned so it stays legible at 60° pitch).
  if (!map.getLayer('fw-tac-route-label'))
    map.addLayer({
      id: 'fw-tac-route-label',
      type: 'symbol',
      source: SRC_ROUTE,
      filter: ['==', ['get', 'role'], 'label'],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': LABEL_FONT_BOLD,
        'text-size': 16,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'text-pitch-alignment': 'viewport',
        'text-offset': [0, -1],
      },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#0b1226', 'text-halo-width': 2.6 },
    });
}

function removeLayers(map: MLMap) {
  for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id);
  for (const id of SOURCES) if (map.getSource(id)) map.removeSource(id);
}

/** Collect real OSM building footprints around the target from the loaded vector tiles. */
function collectBuildings(map: MLMap, target: LngLat, radiusKm = 0.65, max = 1800) {
  const feats = map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }) as MapGeoJSONFeature[];
  const seen = new Set<string>();
  const sims: SimBuilding[] = [];
  const polys: Feature<Polygon>[] = [];
  for (const f of feats) {
    if (sims.length >= max) break;
    const g = f.geometry;
    const rings = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of rings) {
      const outer = poly[0] as LngLat[];
      if (!outer || outer.length < 4) continue;
      const c = ringCentroid(outer);
      if (haversineKm(c, target) > radiusKm) continue;
      const key = `${c[0].toFixed(5)},${c[1].toFixed(5)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const area = ringAreaKm2(outer) * 1e6;
      if (area < 6) continue;
      const h = Number((f.properties as Record<string, unknown>)?.render_height ?? 4) || 4;
      const id = sims.length;
      sims.push({ id, lng: c[0], lat: c[1], areaM2: area, heightM: h });
      polys.push({ type: 'Feature', id, geometry: { type: 'Polygon', coordinates: [outer] }, properties: { h: Math.max(3, h) } });
    }
  }
  return { sims, polys };
}

export function useTacticalScenario({ map, styleRevision, target, wind, stations, reducedMotion, isMn = true }: Args) {
  const isMnRef = useRef(isMn);
  isMnRef.current = isMn;
  const [state, setState] = useState<TacticalState>({ phase: 'idle', buildings: 0, snapshot: null, route: null, orbiting: false });
  const [speed, setSpeed] = useState(1);
  const simRef = useRef<FireSpreadSim | null>(null);
  const tickTimer = useRef<number | null>(null);
  const orbitRaf = useRef<number>(0);
  const markerRef = useRef<Marker | null>(null);
  const windRef = useRef(wind);
  windRef.current = wind;

  const stopTicking = () => {
    if (tickTimer.current) window.clearInterval(tickTimer.current);
    tickTimer.current = null;
  };

  const stopOrbit = useCallback(() => {
    cancelAnimationFrame(orbitRaf.current);
    orbitRaf.current = 0;
    setState((s) => (s.orbiting ? { ...s, orbiting: false } : s));
  }, []);

  // Build / tear down the scenario whenever the target changes (or the style reloads).
  useEffect(() => {
    if (!map || !target) return;
    let cancelled = false;
    addLayers(map);
    setState({ phase: 'loading', buildings: 0, snapshot: null, route: null, orbiting: false });

    // Incident marker (DOM → CSS-animated, GPU-composited).
    const el = document.createElement('div');
    el.className = 'fw-incident-marker';
    el.setAttribute('aria-hidden', 'true');
    markerRef.current?.remove();
    markerRef.current = new (maplibre().Marker)({ element: el }).setLngLat(target).addTo(map);

    let ran = false;
    const runOnce = () => {
      if (ran) return;
      ran = true;
      onIdle();
    };
    // Register before flyTo: with reduced motion the camera jumps and fires moveend synchronously.
    map.once('moveend', () => {
      // Terrain DEM tiles arriving mid-flight can end the flight early at a shallow pitch;
      // settle into the intended oblique view so the 3D scene always reads as 3D.
      if (!cancelled && map.getPitch() < 50) {
        map.easeTo({ pitch: 62, bearing: -28, zoom: Math.max(map.getZoom(), 16), duration: reducedMotion ? 0 : 700 });
      }
      map.once('idle', runOnce);
    });
    const safety = window.setTimeout(runOnce, 7000);

    map.flyTo({
      center: target,
      zoom: 16.2,
      pitch: 62,
      bearing: -28,
      duration: reducedMotion ? 0 : 2200,
      essential: true,
    });

    const onIdle = () => {
      if (cancelled) return;
      const { sims, polys } = collectBuildings(map, target);
      (map.getSource(SRC_SIM) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: polys });
      if (sims.length < 5) {
        simRef.current = null;
        setState((s) => ({ ...s, phase: 'nodata', buildings: sims.length }));
        return;
      }
      const sim = new FireSpreadSim(sims, target, { windSpeedKmh: windRef.current.speedKmh, windFromDeg: windRef.current.fromDeg });
      simRef.current = sim;
      setState((s) => ({ ...s, phase: 'ready', buildings: sims.length, snapshot: sim.snapshot() }));
      paint(sim, Array.from({ length: sims.length }, (_, i) => i));
    };

    const ctrl = new AbortController();
    const [st] = nearestStations(target, stations, 1);
    if (st) {
      void routeFromStation(st, target, ctrl.signal).then((route) => {
        if (cancelled) return;
        const mn = isMnRef.current;
        const label = `${route.distanceKm} ${mn ? 'км' : 'km'}${route.method === 'osrm' ? (mn ? ' (зам)' : ' (road)') : ' ≈'}`;
        (map.getSource(SRC_ROUTE) as GeoJSONSource | undefined)?.setData({
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', geometry: { type: 'LineString', coordinates: route.line }, properties: {} },
            { type: 'Feature', geometry: { type: 'Point', coordinates: route.line[0] }, properties: { role: 'station' } },
            { type: 'Feature', geometry: { type: 'Point', coordinates: pointAlong(route.line, 0.5) }, properties: { role: 'label', label } },
          ],
        });
        setState((s) => ({ ...s, route }));
      });
    }

    // (No marching-ants animation: it forced a full 3D repaint ~12×/s. The route is static;
    // the map only repaints on camera moves and simulation ticks.)

    return () => {
      cancelled = true;
      window.clearTimeout(safety);
      ctrl.abort();
      stopTicking();
      cancelAnimationFrame(orbitRaf.current);
      markerRef.current?.remove();
      markerRef.current = null;
      simRef.current = null;
      if (map.getStyle()) removeLayers(map);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, target?.[0], target?.[1], styleRevision]);

  const paint = useCallback(
    (sim: FireSpreadSim, changed: number[]) => {
      if (!map) return;
      for (const i of changed) map.setFeatureState({ source: SRC_SIM, id: i }, { b: sim.state[i] });
      const embers = sim.buildings
        .filter((_, i) => sim.state[i] === BurnState.Burning)
        .map((b) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [b.lng, b.lat] }, properties: {} }));
      (map.getSource(SRC_EMBER) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: embers });
      if (sim.tick % 2 === 0 || sim.tick < 3) {
        const w = windRef.current;
        (map.getSource(SRC_PLUME) as GeoJSONSource | undefined)?.setData(
          embers.length ? plumeShells(sim.fireCentroid(), w.fromDeg, w.speedKmh, sim.tick) : EMPTY_FC
        );
      }
    },
    [map]
  );

  const play = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    stopTicking();
    setState((s) => ({ ...s, phase: 'running' }));
    tickTimer.current = window.setInterval(() => {
      if (document.hidden) return;
      const snap = sim.step();
      paint(sim, snap.changed);
      setState((s) => ({ ...s, snapshot: snap }));
      if ((snap.burning === 0 && snap.tick > 1) || snap.tick >= 90) {
        stopTicking();
        setState((s) => ({ ...s, phase: 'paused' }));
      }
    }, Math.round(380 / speed));
  }, [paint, speed]);

  const pause = useCallback(() => {
    stopTicking();
    setState((s) => ({ ...s, phase: 'paused' }));
  }, []);

  const reset = useCallback(() => {
    stopTicking();
    const sim = simRef.current;
    if (!sim || !map || !target) return;
    const next = new FireSpreadSim(sim.buildings, target, { windSpeedKmh: windRef.current.speedKmh, windFromDeg: windRef.current.fromDeg });
    simRef.current = next;
    paint(next, Array.from({ length: next.buildings.length }, (_, i) => i));
    (map.getSource(SRC_PLUME) as GeoJSONSource | undefined)?.setData(EMPTY_FC);
    setState((s) => ({ ...s, phase: 'ready', snapshot: next.snapshot() }));
  }, [map, target, paint]);

  // Restart timer when speed changes mid-run.
  useEffect(() => {
    if (state.phase === 'running') play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);

  const camera = useCallback(
    (preset: CameraPreset) => {
      if (!map || !target) return;
      stopOrbit();
      const opts =
        preset === 'top'
          ? { pitch: 0, bearing: 0, zoom: 15.6 }
          : preset === 'oblique'
          ? { pitch: 60, bearing: -28, zoom: 16.2 }
          : { pitch: 76, bearing: (windRef.current.fromDeg + 180) % 360, zoom: 17.2 };
      map.easeTo({ center: target, ...opts, duration: reducedMotion ? 0 : 1100 });
    },
    [map, target, reducedMotion, stopOrbit]
  );

  const toggleOrbit = useCallback(() => {
    if (!map || !target) return;
    if (orbitRaf.current) {
      stopOrbit();
      return;
    }
    if (reducedMotion) return;
    setState((s) => ({ ...s, orbiting: true }));
    map.easeTo({ center: target, pitch: Math.max(55, map.getPitch()), duration: 600 });
    let last = performance.now();
    const spin = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      map.setBearing(map.getBearing() + dt * 0.012);
      orbitRaf.current = requestAnimationFrame(spin);
    };
    const stopOnUser = () => stopOrbit();
    map.once('dragstart', stopOnUser);
    map.once('wheel', stopOnUser);
    window.setTimeout(() => {
      orbitRaf.current = requestAnimationFrame(spin);
    }, 620);
  }, [map, target, reducedMotion, stopOrbit]);

  return { state, play, pause, reset, camera, toggleOrbit, speed, setSpeed };
}

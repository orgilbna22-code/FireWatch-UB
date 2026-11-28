import { useEffect, useRef } from 'react';
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { pointAlong } from '../../../utils/response';
import type { LngLat } from '../../../utils/geo';
import { LABEL_FONT_BOLD } from '../mapTheme';

/**
 * Station → point response line on the main risk map.
 *  - `estimated`: dashed straight connector (never pretends to be a road), fades in.
 *  - `osrm`: solid road route with a cool→warm gradient (station = help, point = fire)
 *    that draws itself in ONCE (~0.9 s, line-gradient over line-progress; skipped
 *    with reduced motion). No continuous animation → no idle repaints.
 * A km label sits at the length midpoint; the target pin is shown whenever a point is set.
 */

export interface ResponseRouteView {
  line: LngLat[];
  label: string;
  method: 'osrm' | 'estimated';
  /** Changes whenever a new draw-in should play. */
  key: string;
}

const SRC = 'fw-resp';
const SRC_ROAD = 'fw-resp-road';
const LAYERS = ['fw-resp-straight', 'fw-resp-road-casing', 'fw-resp-road', 'fw-resp-ends', 'fw-resp-label'];

const C0 = [45, 212, 191]; // teal  (station)
const C1 = [245, 158, 11]; // amber
const C2 = [255, 90, 31]; // ember (point)

function mix(a: number[], b: number[], t: number) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}
function colorAt(t: number) {
  return t < 0.5 ? mix(C0, C1, t / 0.5) : mix(C1, C2, (t - 0.5) / 0.5);
}

function gradient(progress: number): ExpressionSpecification {
  const p = Math.max(0.002, Math.min(1, progress));
  const stops: Array<number | string> = [0, colorAt(0)];
  if (p > 0.5) stops.push(0.5, colorAt(0.5));
  if (p >= 1) {
    stops.push(1, colorAt(1));
  } else {
    stops.push(p, colorAt(p), Math.min(0.9999, p + 0.0005), 'rgba(255,90,31,0)', 1, 'rgba(255,90,31,0)');
  }
  return ['interpolate', ['linear'], ['line-progress'], ...stops] as unknown as ExpressionSpecification;
}

function ensure(map: MLMap) {
  if (!map.getSource(SRC)) map.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  if (!map.getSource(SRC_ROAD))
    map.addSource(SRC_ROAD, { type: 'geojson', lineMetrics: true, data: { type: 'FeatureCollection', features: [] } });
  if (!map.getLayer('fw-resp-straight'))
    map.addLayer({
      id: 'fw-resp-straight',
      type: 'line',
      source: SRC,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': '#38bdf8',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 15, 4],
        'line-dasharray': [1.5, 1.6],
        'line-opacity': 0.95,
      },
    });
  if (!map.getLayer('fw-resp-road-casing'))
    map.addLayer({
      id: 'fw-resp-road-casing',
      type: 'line',
      source: SRC_ROAD,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': 'rgba(8,12,30,0.55)',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 15, 10],
        'line-opacity': 0,
        'line-opacity-transition': { duration: 600, delay: 0 },
      },
    });
  if (!map.getLayer('fw-resp-road'))
    map.addLayer({
      id: 'fw-resp-road',
      type: 'line',
      source: SRC_ROAD,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 15, 6],
        'line-gradient': gradient(1),
      },
    });
  if (!map.getLayer('fw-resp-ends'))
    map.addLayer({
      id: 'fw-resp-ends',
      type: 'circle',
      source: SRC,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['match', ['get', 'role'], 'target', 8, 'station', 6, 0],
        'circle-color': ['match', ['get', 'role'], 'target', '#ff5a1f', '#2dd4bf'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': ['match', ['get', 'role'], 'label', 0, 2.5],
      },
    });
  if (!map.getLayer('fw-resp-label'))
    map.addLayer({
      id: 'fw-resp-label',
      type: 'symbol',
      source: SRC,
      filter: ['==', ['get', 'role'], 'label'],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': LABEL_FONT_BOLD,
        'text-size': 15,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'text-offset': [0, -0.9],
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#0b1226',
        'text-halo-width': 2.4,
      },
    });
}

export function useResponseRoute(
  map: MLMap | null,
  styleRevision: number,
  target: LngLat | null,
  route: ResponseRouteView | null,
  stationPt: LngLat | null,
  reducedMotion: boolean,
  hidden: boolean
) {
  const raf = useRef(0);
  const lastKey = useRef('');

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      if (!map.getStyle()) return;
      ensure(map);
      for (const id of LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', hidden ? 'none' : 'visible');
      const feats: GeoJSON.Feature[] = [];
      if (target) feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: target }, properties: { role: 'target' } });
      if (route && stationPt) feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: stationPt }, properties: { role: 'station' } });
      if (route && route.method === 'estimated')
        feats.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: route.line }, properties: {} });
      if (route)
        feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: pointAlong(route.line, 0.5) }, properties: { role: 'label', label: route.label } });
      (map.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: feats });

      const road = route && route.method === 'osrm';
      (map.getSource(SRC_ROAD) as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: road ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: route.line }, properties: {} }] : [],
      });
      if (map.getLayer('fw-resp-road-casing')) map.setPaintProperty('fw-resp-road-casing', 'line-opacity', road ? 1 : 0);

      cancelAnimationFrame(raf.current);
      if (!road || !map.getLayer('fw-resp-road')) return;
      if (reducedMotion || lastKey.current === route.key) {
        map.setPaintProperty('fw-resp-road', 'line-gradient', gradient(1));
        lastKey.current = route.key;
        return;
      }
      lastKey.current = route.key;
      const t0 = performance.now();
      const DURATION = 900;
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / DURATION);
        const eased = 1 - Math.pow(1 - t, 3);
        if (map.getLayer('fw-resp-road')) map.setPaintProperty('fw-resp-road', 'line-gradient', gradient(eased));
        if (t < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    };
    // isStyleLoaded() is also false while tiles stream in, which deferred updates;
    // styleRevision > 0 already means the style (and our slots) exist.
    if (styleRevision === 0) return;
    try {
      apply();
    } catch {
      map.once('idle', apply);
    }
    return () => cancelAnimationFrame(raf.current);
  }, [map, styleRevision, target, route, stationPt, reducedMotion, hidden]);
}

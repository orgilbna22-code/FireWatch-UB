import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Map as MLMap, StyleSpecification } from 'maplibre-gl';
import { loadMaplibre } from './maplibreLoader';
import { BASEMAPS, CUSTOM_STYLE_BASE, GLYPHS_URL, TERRAIN_SOURCE, UB_MAX_BOUNDS, type BasemapId } from '../mapTheme';

/** Minimal style used when the basemap provider is unreachable (offline / blocked). */
const OFFLINE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0d1324' } }],
};

export interface MapLibreState {
  map: MLMap | null;
  /** Increments every time a style finishes loading; overlay layers re-attach on change. */
  styleRevision: number;
  /** `webgl` = no WebGL support; `basemap` = tiles unreachable (running on offline style). */
  error: 'webgl' | 'basemap' | null;
  loaded: boolean;
}

interface Options {
  basemap: BasemapId;
  center: [number, number];
  zoom: number;
}

export const TERRAIN_SOURCE_ID = 'fw-terrain';
export const HILLSHADE_SOURCE_ID = 'fw-hillshade-dem';

function addTerrainSources(map: MLMap) {
  if (!map.getSource(TERRAIN_SOURCE_ID)) map.addSource(TERRAIN_SOURCE_ID, { ...TERRAIN_SOURCE });
  // MapLibre recommends a separate DEM source for hillshade to avoid tile-size conflicts.
  if (!map.getSource(HILLSHADE_SOURCE_ID)) map.addSource(HILLSHADE_SOURCE_ID, { ...TERRAIN_SOURCE });
}

export function useMapLibre(containerRef: RefObject<HTMLDivElement | null>, opts: Options): MapLibreState {
  const [state, setState] = useState<MapLibreState>({ map: null, styleRevision: 0, error: null, loaded: false });
  const mapRef = useRef<MLMap | null>(null);
  const currentBasemap = useRef<BasemapId>(opts.basemap);
  const fellBackRef = useRef(false);

  // Create the map once — after the MapLibre chunk has loaded, so the map UI paints first.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    loadMaplibre()
      .then((ml) => {
        if (disposed || mapRef.current) return;
        cleanup = createMap(ml, el);
      })
      .catch(() => {
        if (!disposed) setState((s) => ({ ...s, error: 'webgl' }));
      });
    return () => {
      disposed = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function createMap(ml: typeof import('maplibre-gl'), el: HTMLDivElement): (() => void) | undefined {
    const { AttributionControl, ScaleControl } = ml;
    let map: MLMap;
    try {
      map = new ml.Map({
        container: el,
        style: BASEMAPS.find((b) => b.id === opts.basemap)?.style ?? BASEMAPS[0].style,
        center: opts.center,
        zoom: opts.zoom,
        minZoom: 7,
        maxZoom: 18.5,
        maxPitch: 78,
        maxBounds: UB_MAX_BOUNDS,
        attributionControl: false,
        canvasContextAttributes: { antialias: true },
        fadeDuration: 180,
        dragRotate: true,
        touchPitch: true,
        renderWorldCopies: false,
      });
    } catch {
      setState((s) => ({ ...s, error: 'webgl' }));
      return undefined;
    }
    mapRef.current = map;
    // Dev/e2e hook for debugging and Playwright smoke tests (not used by the app itself).
    (window as unknown as { __fwMap?: MLMap }).__fwMap = map;
    // Credits are rendered by React (MapAttribution) unless tiles come from an unknown server.
    if (CUSTOM_STYLE_BASE) map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left');
    map.keyboard.enable();
    // The OpenFreeMap style references a "wood-pattern" sprite that its own sprite sheet lacks, which
    // logs a warning on every load. MapLibre 6 warns before it fires `styleimagemissing`, so the
    // resolver (called first) supplies a transparent pixel for any missing style image instead.
    map.setMissingStyleImageResolver((id) => {
      if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
    });

    const onStyleLoad = () => {
      try {
        addTerrainSources(map);
      } catch {
        /* style without sources still renders */
      }
      setState((s) => ({ ...s, map, styleRevision: s.styleRevision + 1, loaded: true }));
    };
    map.on('style.load', onStyleLoad);

    // Basemap unreachable → keep the app usable on a plain offline style.
    let styleErrors = 0;
    const onError = (e: { error?: { status?: number; message?: string }; sourceId?: string }) => {
      const isStyleFailure = !map.isStyleLoaded() && !e.sourceId;
      if (isStyleFailure && !fellBackRef.current) {
        styleErrors += 1;
        if (styleErrors >= 1) {
          fellBackRef.current = true;
          map.setStyle(OFFLINE_STYLE);
          setState((s) => ({ ...s, error: 'basemap' }));
        }
      }
    };
    map.on('error', onError);

    const canvas = map.getCanvas();
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setState((s) => ({ ...s, error: 'webgl' }));
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    // Glass → solid while the camera moves (no per-frame re-blur of the WebGL canvas),
    // plus adaptive quality: if the map renders < 30 fps while moving, drop to 1× pixel
    // ratio and switch the UI to the low-power (no-blur) look for the rest of the session.
    const root = document.documentElement;
    let frames = 0;
    let moveStart = 0;
    let slowMoves = 0;
    let degraded = false;
    const onRender = () => {
      frames += 1;
    };
    const onMoveStart = () => {
      root.classList.add('fw-map-moving');
      frames = 0;
      moveStart = performance.now();
      map.on('render', onRender);
    };
    const onMoveEnd = () => {
      root.classList.remove('fw-map-moving');
      map.off('render', onRender);
      const secs = (performance.now() - moveStart) / 1000;
      if (degraded || secs < 0.6) return;
      const fps = frames / secs;
      slowMoves = fps < 30 ? slowMoves + 1 : Math.max(0, slowMoves - 1);
      if (slowMoves >= 2) {
        degraded = true;
        if ((window.devicePixelRatio || 1) > 1) map.setPixelRatio(1);
        root.classList.add('fw-lowpower');
      }
    };
    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);

    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => map.resize());
    });
    ro.observe(el);

    setState((s) => ({ ...s, map }));

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      map.off('style.load', onStyleLoad);
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
      map.off('render', onRender);
      root.classList.remove('fw-map-moving');
      map.off('error', onError);
      map.remove();
      mapRef.current = null;
      setState({ map: null, styleRevision: 0, error: null, loaded: false });
    };
  }

  // Switch basemap without recreating the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentBasemap.current === opts.basemap) return;
    currentBasemap.current = opts.basemap;
    const next = BASEMAPS.find((b) => b.id === opts.basemap);
    if (!next) return;
    fellBackRef.current = false;
    setState((s) => ({ ...s, error: s.error === 'basemap' ? null : s.error }));
    map.setStyle(next.style, { diff: false });
  }, [opts.basemap]);

  return state;
}

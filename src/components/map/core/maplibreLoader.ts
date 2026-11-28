/**
 * MapLibre is ~1 MB of JS. Importing it statically made the whole map page
 * (search bar, welcome card, panels) wait for it to download AND evaluate
 * before anything painted (Lighthouse mobile: LCP 5 s, TBT 2.5–4.4 s).
 * It is now loaded on demand: the map UI renders first, the engine streams in
 * behind it, and only the code that needs MapLibre values (Map, Popup, Marker)
 * touches it — after `loadMaplibre()` has resolved.
 */
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

type MaplibreModule = typeof import('maplibre-gl');

let mod: MaplibreModule | null = null;
let pending: Promise<MaplibreModule> | null = null;

export function loadMaplibre(): Promise<MaplibreModule> {
  if (mod) return Promise.resolve(mod);
  pending ??= Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([m]) => {
    m.setWorkerUrl(workerUrl);
    mod = m;
    return m;
  });
  return pending;
}

/** The loaded module. Only call after `loadMaplibre()` resolved (i.e. once a map exists). */
export function maplibre(): MaplibreModule {
  if (!mod) throw new Error('maplibre-gl used before loadMaplibre() resolved');
  return mod;
}

/** Start the download early (e.g. on hover/focus of "open map") without blocking. */
export function prefetchMaplibre() {
  void loadMaplibre().catch(() => undefined);
}

import { useSyncExternalStore } from 'react';

/**
 * Tiny store for "when did we last get live weather?" — lets always-loaded UI
 * (offline banner) show freshness WITHOUT importing the live-weather module and
 * its baked district data into the entry chunk (measured: +135 kB).
 */
let lastMs: number | null = null;
const subs = new Set<() => void>();

export function setLastLiveMs(ms: number | null) {
  if (ms === lastMs) return;
  lastMs = ms;
  subs.forEach((f) => f());
}

export function useLastLiveMs(): number | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => lastMs,
    () => null
  );
}

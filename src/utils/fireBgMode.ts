export type FireBackgroundMode = 'vivid' | 'soft' | 'off';

export const FIRE_BG_EVENT = 'fw-bg-mode-change';

/**
 * Low-power heuristic: the decorative backdrop must never cost frames on weak
 * devices, so it starts OFF there (users can still switch it on in Settings).
 */
export function isLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = window.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) return true;
  return false;
}

export function readFireBgMode(fallback: FireBackgroundMode = 'soft'): FireBackgroundMode {
  try {
    const saved = localStorage.getItem('firewatch_bg_mode');
    if (saved === 'vivid' || saved === 'soft' || saved === 'off') return saved;
  } catch {
    // ignore storage restriction
  }
  return isLowPowerDevice() ? 'off' : fallback;
}

export function publishFireBgMode(mode: FireBackgroundMode): void {
  try {
    localStorage.setItem('firewatch_bg_mode', mode);
  } catch {
    // ignore storage restriction
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<FireBackgroundMode>(FIRE_BG_EVENT, { detail: mode }));
  }
}

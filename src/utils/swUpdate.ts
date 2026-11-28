/**
 * Service-worker update plumbing.
 * - A new SW installs in the background and WAITS (sw.js no longer auto-skips).
 * - We announce it with a window event; the UpdateToast asks the user.
 * - Accept → postMessage SKIP_WAITING → exactly one reload on controllerchange.
 * - Checks for a new build hourly and when the tab becomes visible again.
 */
export const SW_UPDATE_EVENT = 'fw-sw-update';

let waiting: ServiceWorker | null = null;

export function pendingUpdate(): boolean {
  return waiting != null;
}

function announce(sw: ServiceWorker) {
  waiting = sw;
  window.dispatchEvent(new Event(SW_UPDATE_EVENT));
}

export function watchServiceWorker(reg: ServiceWorkerRegistration) {
  // Only an UPDATE (an existing controller) needs the toast; a first install just works.
  if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const sw = reg.installing;
    if (!sw) return;
    sw.addEventListener('statechange', () => {
      if (sw.state === 'installed' && navigator.serviceWorker.controller) announce(sw);
    });
  });
  const check = () => reg.update().catch(() => undefined);
  window.setInterval(check, 60 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}

export function applyUpdate() {
  if (!waiting) {
    window.location.reload();
    return;
  }
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

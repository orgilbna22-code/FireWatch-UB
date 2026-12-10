/* FIREWATCH UB Service Worker
 *  - App shell + hashed bundles (incl. the baked REAL OSM geodata) → offline-capable.
 *  - Map tiles / fonts / DEM → stale-while-revalidate, capped, so the last viewed
 *    area of the map keeps working offline.
 *  - Last-known risk inputs (/api/weather, /api/ml/status, public heat) →
 *    network-first; when offline the cached JSON is re-labelled as STALE so the
 *    UI never presents an old reading as live.
 *  - Never caches writes, admin or AI endpoints.
 *  - Updates wait for the user (toast → SKIP_WAITING → one reload), so a tab is
 *    never left with an index.html whose chunks were deleted.
 */
const VERSION = 'v5';
const SHELL = `firewatch-shell-${VERSION}`;
const TILES = `firewatch-tiles-${VERSION}`;
const DATA = `firewatch-data-${VERSION}`;
const MAX_TILE_ENTRIES = 700;

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/theme-init.js',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
];

const TILE_HOSTS = [
  'tiles.openfreemap.org',
  's3.amazonaws.com',
  'elevation-tiles-prod.s3.amazonaws.com',
  'server.arcgisonline.com',
  'services.arcgisonline.com',
];

const LAST_KNOWN_API = ['/api/weather', '/api/ml/status', '/api/incidents/public-heat'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(APP_SHELL_URLS).catch(() => undefined))
  );
  // No automatic skipWaiting(): an open tab keeps the build it booted with (its lazy
  // chunks stay cached) until the user accepts the "new version" toast.
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL, TILES, DATA]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

function staleWhileRevalidate(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            cache.put(request, response.clone()).then(() => trimCache(cacheName, MAX_TILE_ENTRIES)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    })
  );
}

async function lastKnownJson(request) {
  const cache = await caches.open(DATA);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const response = await fetch(request, { signal: ctrl.signal });
    clearTimeout(timer);
    if (response.ok) cache.put(request, response.clone()).catch(() => undefined);
    return response;
  } catch {
    const cached = await cache.match(request);
    if (!cached) return new Response(JSON.stringify({ status: 'unavailable', offline: true }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    // Re-label the cached reading so it is never shown as LIVE.
    try {
      const body = await cached.json();
      if (body && typeof body === 'object') {
        if ('status' in body) body.status = 'stale';
        if ('isLive' in body) body.isLive = false;
        if ('stale' in body) body.stale = true;
        body.errorReason = 'Offline — last known data from this device';
        body.offline = true;
      }
      return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'X-FireWatch-Offline': '1' } });
    } catch {
      return cached;
    }
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Cross-origin map tiles, glyphs, sprites, DEM
  if (url.origin !== self.location.origin) {
    if (TILE_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(request, TILES));
    return;
  }

  // Last-known risk inputs (read-only, public)
  if (LAST_KNOWN_API.some((p) => url.pathname === p) && !url.searchParams.has('force')) {
    event.respondWith(lastKnownJson(request));
    return;
  }

  // Never intercept other API calls or Vite dev modules, nor the standalone parents page
  // (/eh.html): its navigation would otherwise be stored as the app's offline '/index.html'.
  if (
    url.pathname === '/eh.html' ||
    url.pathname.startsWith('/eh/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  // Network-first for navigations and boot files so new deploys show up immediately
  if (request.mode === 'navigate' || url.pathname === '/manifest.webmanifest' || url.pathname === '/theme-init.js') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            const key = request.mode === 'navigate' ? '/index.html' : request;
            caches.open(SHELL).then((cache) => cache.put(key, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request.mode === 'navigate' ? '/index.html' : request))
    );
    return;
  }

  // Cache-first for immutable hashed bundles (includes the baked geodata chunks)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(SHELL).then((cache) => cache.put(request, copy)).catch(() => undefined);
            }
            return response;
          })
      )
    );
    return;
  }

  event.respondWith(staleWhileRevalidate(request, SHELL));
});

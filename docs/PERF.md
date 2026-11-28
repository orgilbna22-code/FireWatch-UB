# FIREWATCH UB — Performance, Compression & Lazy Asset Pipeline (Phase 25)

Every metric in this report was measured directly against `npm run build` (`vite 8.3.8`, Node `v22.23.2` built-in `node:zlib`) and a live `NODE_ENV=production node dist-server/server.mjs` HTTP check. No external `compression` npm package or bundle-analyzer dependency was added.

---

## 1. Initial Load Budget (Before vs After)

### A. Initial Entry JS + CSS + HTML (`dist/`)

| Asset | Before (Raw) | Before (Gzip / Brotli) | After (Raw) | After (Gzip / Brotli) | Delta (Brotli) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Entry application JS (`index-*.js`) | 886,845 B | 255,748 B / 206,436 B | 244,059 B | 66,382 B / 52,914 B | -153,522 B |
| Split immutable React vendor (`vendor-react-*.js`) | *(bundled in entry)* | — | 431,256 B | 128,247 B / 104,380 B | *(cached 1 yr immutable)* |
| **Combined Initial JS** | **886,845 B** | **255,748 B / 206,436 B** | **675,315 B** | **194,629 B / 157,294 B** | **-49,142 B (-23.8%)** |
| Entry CSS (`index-*.css`) | 107,954 B | 17,624 B / 13,971 B | 108,139 B | 17,638 B / 13,966 B | -5 B |
| Render-blocking Leaflet CSS (`unpkg.com`) | External blocking `<link>` | — | **0 B** on initial paint (lazy chunk `RiskMap-*.css`: 15,095 B raw / 5,667 B br) | — | **Eliminated blocking `<head>` request** |
| HTML document (`index.html`) | 4,185 B | 1,468 B / 1,119 B | 4,100 B | 1,390 B / 1,035 B | -84 B (-7.5%) |

### B. Deferred / Lazy-Loaded Route & UI Chunks

Moved out of the eager initial entry bundle into on-demand `React.lazy(...)` chunks:

| Chunk | Raw Size | Gzip | Brotli | Trigger |
| --- | ---: | ---: | ---: | --- |
| `MobileMenuDrawer-*.js` (`motion/react`) | 141,464 B | 45,496 B | 40,307 B | Mobile drawer button opened |
| `RiskMap-*.js` + `RiskMap-*.css` (`leaflet`) | 278,885 B + 15,095 B | 78,733 B + 6,363 B | 67,008 B + 5,667 B | `#map` route |
| `AdminDataGate-*.js` | 76,702 B | 17,493 B | 14,709 B | `#sources` admin unlock |
| `PersonalPortal-*.js` | 55,487 B | 13,622 B | 11,355 B | `#personal` route |
| `LandingSections-*.js` | 28,343 B | 6,460 B | 5,276 B | Below-the-fold landing sections |
| `DataSourcesModal-*.js` | 27,171 B | 7,303 B | 6,043 B | Governance modal opened |
| `FamilyQuickView-*.js` | 17,755 B | 5,270 B | 4,438 B | Family mode opened or `#safety` |
| `AboutModal-*.js` | 7,813 B | 2,853 B | 2,317 B | About modal opened |
| `GlobalFireBackground-*.js` | 9,179 B | 3,426 B | 2,999 B | Mounted via `requestIdleCallback` (with static dark backdrop shell during first paint) |
| `AmbientFireBackground-*.js` | 4,176 B | 1,770 B | 1,587 B | Lazy inside `LandingHero`, skipped when `prefers-reduced-motion`, `Save-Data`, or `deviceMemory <= 2` |

---

## 2. Image & Dead Asset Cleanup

| Item | Before | After | Savings |
| --- | ---: | ---: | ---: |
| Unused `/public/assets/aistudio/*` (6 debug PNGs) | 990,889 B | Removed (0 B) | **-990,889 B** |
| Duplicate `/src/assets/images/*` | 4,541,251 B | Removed (0 B) | **-4,541,251 B** |
| 4× JPEG showcase images in `/public/assets/images/` (full payload) | 4,541,251 B (`.jpg` only) | 672,576 B (4× progressive `.jpg`) + responsive WebP (`400w`/`800w`/`1200w`) & `800w` AVIF (`2,734,093 B` total across all 20 variants) | **-85.2% on `.jpg` fallbacks**; typical card (`400w` WebP) transfers **22.8–45.9 KB** vs **1,012–1,391 KB** (~**96–98%** smaller) |

Responsive `<picture>` delivery with explicit `width={960} height={717}`, `loading="lazy"`, and `decoding="async"` is wired in `src/data/ubMediaAssets.ts`, `src/components/map/AreaAnalysisPanel.tsx`, and `src/components/common/RealPhotoModal.tsx`.

Note on existing Git clones: deleting unused assets from the working directory leaves tracked copies if present in upstream history — run `git rm -r --cached public/assets/aistudio src/assets/images` when committing in Git.

---

## 3. Built-in `node:zlib` Compression & HTTP Header Verification

Implemented without external middleware in `scripts/precompress.mjs` and `src/server/compression.ts`:

- **Build-time precompression (`scripts/precompress.mjs`)**: Generates `.br` (`BROTLI_QUALITY = 11`) and `.gz` (`level = 9`) siblings across `dist/` for `.js`, `.mjs`, `.css`, `.svg`, `.json`, `.webmanifest`, `.html`, `.txt`, and `.xml` when smaller than the raw asset (40 files: `1657.4 KB` raw -> `383.4 KB` `.br`, `460.8 KB` `.gz`). Skips `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.ico`, `.woff2`, and pre-encoded variants.
- **Static serving (`createPrecompressedStaticMiddleware`, `sendPrecompressedStaticFile`)**:
  - Negotiates `br` then `gzip` via `Accept-Encoding` (`Vary: Accept-Encoding` always appended).
  - `/assets/*` served with `Cache-Control: public, max-age=31536000, immutable`.
  - `/sw.js` and `index.html` served with `Cache-Control: no-cache, no-store, must-revalidate`.
  - Images and already-compressed files bypass encoding.
- **Dynamic API / HTML compression (`createDynamicCompressionMiddleware`)**: Compresses compressible text/JSON/HTML responses `>= 1024 B` using `node:zlib` only when `res.getHeader('Content-Encoding')` is unset, honoring `DISABLE_DYNAMIC_COMPRESSION=1` so Render's edge proxy never double-compresses payloads.

### Verified HTTP Probe (`NODE_ENV=production node dist-server/server.mjs`)

| Request | `Accept-Encoding` | Status | `Content-Encoding` | `Vary` | `Cache-Control` | Wire Bytes |
| --- | --- | ---: | --- | --- | --- | ---: |
| `/` | `br, gzip` | 200 | `br` | `Accept-Encoding` | `no-cache, no-store, must-revalidate` | 1,035 B |
| `/` | `gzip` | 200 | `gzip` | `Accept-Encoding` | `no-cache, no-store, must-revalidate` | 1,376 B |
| `/` | `identity` | 200 | *(none)* | `Accept-Encoding` | `no-cache, no-store, must-revalidate` | 4,020 B |
| `/assets/index-*.js` | `br, gzip` | 200 | `br` | `Accept-Encoding` | `public, max-age=31536000, immutable` | 151,748 B |
| `/assets/index-*.css` | `br` | 200 | `br` | `Accept-Encoding` | `public, max-age=31536000, immutable` | 13,966 B |
| `/assets/images/ub_ger_hillside_...-800.webp` | `br, gzip` | 200 | *(none)* | *(none)* | `public, max-age=86400` | 103,260 B |
| `/sw.js` | `br, gzip` | 200 | `br` | `Accept-Encoding` | `no-cache, no-store, must-revalidate` | 898 B |
| `/api/health` (85 B) | `br` | 200 | *(skipped `< 1KB`)* | *(none)* | *(none)* | 85 B |

---

## 4. Runtime Main-Thread Budgets

- **Motion & Data Saver Guard (`src/utils/motionBudget.ts`)**: `GlobalFireBackground`, `AmbientFireBackground`, and `FireAnimation` pause canvas `requestAnimationFrame` loops and heavy wobble keyframes when `prefers-reduced-motion: reduce`, `navigator.connection.saveData`, or `navigator.deviceMemory <= 2` is active, and pause whenever `document.hidden` is true (`AudioAmbiance.ts` also skips crackle timers while hidden).
- **Memoization & Incremental Windowing**: `DistrictAnalysis` (12/page), `AreaAnalysisPanel` (16/page), `IncidentHistory` (25/page), and `DataManagementPanel` (25/page) render `React.memo` rows/cards in paginated slices with *"Show more"* controls, preventing synchronous layout bursts across large district/incident datasets.

---

## 5. Honest Scope / Unresolved Measurements

- Live mobile Chromium / mid-range Android Slow-4G Lighthouse LCP/INP/CLS traces cannot run in this sandbox yet because Playwright/Chromium are scheduled for installation in Phase 30; once Chromium is installed locally (`npx playwright install chromium`), run headless traces against `npm run start:prod` to verify field Slow-4G timings against the 2.5s LCP budget.

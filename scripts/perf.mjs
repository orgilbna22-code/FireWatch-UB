#!/usr/bin/env node
/**
 * Lightweight Web-Vitals probe (LCP, CLS, long tasks, JS bytes) against a
 * running PRODUCTION build. Not a Lighthouse replacement — numbers are
 * indicative and the map runs on SwiftShader (software WebGL) headless.
 *   npm run build && PORT=3100 node scripts/start-prod.mjs &
 *   BASE_URL=http://localhost:3100 node scripts/perf.mjs
 */
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const observe = () => {
  window.__perf = { lcp: 0, cls: 0, longTasks: [] };
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__perf.lcp = e.startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__perf.longTasks.push(Math.round(e.duration));
  }).observe({ type: 'longtask', buffered: true });
};

async function run(label, url, { cpu = 1, mobile = false, interact } = {}) {
  const ctx = await browser.newContext(
    mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }
  );
  const page = await ctx.newPage();
  await page.addInitScript(observe);
  await page.addInitScript(() => localStorage.setItem('fw_map_welcome_v2', 'true'));
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  let jsBytes = 0;
  page.on('response', async (r) => {
    if (r.url().endsWith('.js') || r.url().endsWith('.mjs')) {
      const len = Number(r.headers()['content-length'] ?? 0);
      jsBytes += len;
    }
  });
  const t0 = Date.now();
  await page.goto(`${BASE}${url}`, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  let interaction = null;
  if (interact) interaction = await interact(page);
  const perf = await page.evaluate(() => window.__perf);
  const lt = perf.longTasks;
  console.log(
    JSON.stringify({
      label,
      cpu: `${cpu}x`,
      loadMs: Date.now() - t0,
      lcpMs: Math.round(perf.lcp),
      cls: +perf.cls.toFixed(3),
      longTasks: lt.length,
      maxLongTaskMs: lt.length ? Math.max(...lt) : 0,
      jsTransferKB: Math.round(jsBytes / 1024),
      ...(interaction ?? {}),
    })
  );
  await ctx.close();
}

const panMap = async (page) => {
  await page.waitForFunction(() => window.__fwMap?.isStyleLoaded(), undefined, { timeout: 60000 });
  await page.evaluate(() => (window.__perf.longTasks = []));
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const m = window.__fwMap;
        let n = 0;
        const t0 = performance.now();
        const tick = () => {
          n += 1;
          if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
          else resolve(n);
        };
        requestAnimationFrame(tick);
        m.easeTo({ center: [107.0, 47.95], zoom: 12.5, duration: 2800 });
      })
  );
  const lt = await page.evaluate(() => window.__perf.longTasks);
  return { panFps: Math.round(frames / 3), panLongTasksOver100ms: lt.filter((d) => d > 100).length };
};

await run('landing (desktop)', '/');
await run('landing (mobile, 4x CPU)', '/', { cpu: 4, mobile: true });
await run('map + 3 s camera move (desktop)', '/#map', { interact: panMap });
await run('map + 3 s camera move (mobile, 4x CPU)', '/#map', { cpu: 4, mobile: true, interact: panMap });
await browser.close();

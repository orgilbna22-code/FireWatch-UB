#!/usr/bin/env node
/**
 * CPU-profile the map page start-up (dev server → readable function names).
 *   npm run dev   (another terminal)
 *   node scripts/profile-map.mjs [--cpu=4]
 * Prints self-time by function and by source file for the first ~8 s.
 */
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const CPU = Number((process.argv.find((a) => a.startsWith('--cpu=')) ?? '--cpu=4').split('=')[1]);
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 412, height: 823 } });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem('fw_map_welcome_v2', 'true'));
// warm the dev server's module graph so transform time is not profiled
await page.goto(`${BASE}/#map`);
await page.waitForFunction(() => window.__fwMap && window.__fwMap.isStyleLoaded(), undefined, { timeout: 120000 });

const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
await page.reload();
await page.waitForFunction(() => window.__fwMap && window.__fwMap.isStyleLoaded(), undefined, { timeout: 120000 });
await page.waitForTimeout(3000);
const { profile } = await cdp.send('Profiler.stop');
await browser.close();

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
const dt = profile.timeDeltas;
for (let i = 0; i < profile.samples.length; i++) {
  const n = byId.get(profile.samples[i]);
  self.set(n.id, (self.get(n.id) ?? 0) + (dt[i] ?? 0) / 1000);
}
const fn = new Map();
const file = new Map();
for (const [id, ms] of self) {
  const n = byId.get(id);
  const cf = n.callFrame;
  if (['(idle)', '(program)', '(root)'].includes(cf.functionName)) continue;
  const f = (cf.url || '(native)').replace(/^.*?\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '');
  const k = `${cf.functionName || '(anon)'}  ${f}:${cf.lineNumber + 1}`;
  fn.set(k, (fn.get(k) ?? 0) + ms);
  file.set(f, (file.get(f) ?? 0) + ms);
}
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v).toString().padStart(6)} ms  ${k}`).join('\n');
console.log(`CPU ${CPU}x — self time by FILE\n${top(file, 18)}\n\nself time by FUNCTION\n${top(fn, 30)}`);

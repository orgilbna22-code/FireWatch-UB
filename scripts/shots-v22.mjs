#!/usr/bin/env node
/** v2.2 verification shots: response card + routes, light/dark, desktop/mobile. Usage: node scripts/shots-v22.mjs [prefix] */
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots', 'v22');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const prefix = process.argv[2] ?? 'after';
const osrm = process.argv.includes('--road');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const theme of ['dark', 'light']) {
  for (const [vp, w, h] of [['desktop', 1440, 900], ['mobile', 360, 760]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.warn('pageerror:', e.message));
    await page.addInitScript((t) => {
      localStorage.setItem('fw_map_welcome_v2', 'true');
      localStorage.setItem('firewatch_theme', t);
    }, theme);
    await page.goto(`${BASE}/#map/bzd-16`);
    await page.waitForFunction(() => window.__fwMap && window.__fwMap.isStyleLoaded(), undefined, { timeout: 90000 });
    await page.waitForTimeout(3500);
    const card = page.locator('.fw-resp-card');
    await card.waitFor({ timeout: 20000 });
    if (vp === 'mobile') await page.locator('aside button[aria-expanded]').first().click();
    await card.scrollIntoViewIfNeeded();
    if (osrm && theme === 'dark' && vp === 'desktop') {
      await page.getByRole('button', { name: /Замаар хэмжих/ }).click();
      await page.waitForTimeout(6000);
    }
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, `${prefix}-resp-${vp}-${theme}.png`) });
    console.log('✓', `${prefix}-resp-${vp}-${theme}`);
    await ctx.close();
  }
}
await browser.close();

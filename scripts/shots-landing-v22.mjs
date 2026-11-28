#!/usr/bin/env node
/** v2.2 landing shots, light/dark × desktop/mobile (plain Chromium; no map). */
import { chromium } from '@playwright/test';
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const browser = await chromium.launch();
for (const theme of ['light', 'dark']) {
  for (const [vp, w, h] of [['desktop', 1440, 900], ['mobile', 360, 780]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.warn('pageerror:', e.message));
    await page.addInitScript((t) => localStorage.setItem('firewatch_theme', t), theme);
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `docs/screenshots/v22/after-home-${vp}-${theme}.png` });
    if (vp === 'desktop') {
      await page.mouse.wheel(0, 1500);
      await page.waitForTimeout(1300);
      await page.screenshot({ path: `docs/screenshots/v22/after-home-scroll-${theme}.png` });
    }
    console.log('✓', vp, theme);
    await ctx.close();
  }
}
await browser.close();

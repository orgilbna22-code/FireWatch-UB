#!/usr/bin/env node
/** v2.2: tactical scene with the on-route km label + HUD distance block. */
import { chromium } from '@playwright/test';
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.argv[2] ?? 'docs/screenshots/v22/after-tactical-route.png';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.warn('pageerror:', e.message));
await page.addInitScript(() => { localStorage.setItem('fw_map_welcome_v2', 'true'); localStorage.setItem('firewatch_theme', 'dark'); });
await page.goto(`${BASE}/#map/bzd-16`);
await page.waitForFunction(() => window.__fwMap && window.__fwMap.isStyleLoaded(), undefined, { timeout: 90000 });
await page.waitForTimeout(3000);
await page.locator('aside').getByRole('button', { name: /3D сценари/ }).click();
await page.waitForTimeout(14000);
await page.screenshot({ path: out });
console.log('✓', out);
await browser.close();

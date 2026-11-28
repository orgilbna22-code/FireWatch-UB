#!/usr/bin/env node
/**
 * Captures README / CHANGELOG screenshots with headless Chromium (SwiftShader WebGL).
 *   npm run dev            (in another terminal)
 *   node scripts/screenshots.mjs [only-name]
 * Output: docs/screenshots/*.png
 */
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const only = process.argv[2];

const waitMap = (page) =>
  page.waitForFunction(() => {
    const m = window.__fwMap;
    return Boolean(m && m.isStyleLoaded());
  }, undefined, { timeout: 90_000 });

const settle = (page, ms = 2500) => page.waitForTimeout(ms);

async function shot(page, name) {
  if (only && only !== name) return;
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log('✓', name);
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
await page.addInitScript(() => localStorage.setItem('fw_map_welcome_v2', 'true'));
page.on('pageerror', (e) => console.warn('pageerror:', e.message));

await page.goto(`${BASE}/`);
await settle(page, 3000);
await shot(page, 'landing');

await page.goto(`${BASE}/#map`);
await waitMap(page);
await settle(page);
await shot(page, 'map-overview');

await page.getByRole('combobox').fill('баянзурх 5');
await page.getByRole('combobox').press('Enter');
await settle(page, 3500);
await waitMap(page);
await shot(page, 'map-khoroo-panel');

await page.locator('aside').getByRole('button', { name: /3D сценари/ }).click();
await settle(page, 6000);
await page.getByRole('button', { name: /Симуляц эхлүүлэх/ }).click({ timeout: 30_000 }).catch(() => {});
await settle(page, 9000);
await shot(page, 'tactical-3d');

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m = await mobile.newPage();
await m.addInitScript(() => localStorage.setItem('fw_map_welcome_v2', 'false'));
await m.goto(`${BASE}/#map`);
await waitMap(m);
await settle(m, 6000);
await shot(m, 'mobile-map');

await browser.close();

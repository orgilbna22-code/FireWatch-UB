#!/usr/bin/env node
/**
 * PWA behaviour check against the PRODUCTION server (SW only registers in prod):
 *   npm run build && PORT=3100 npm run start:prod
 *   BASE_URL=http://localhost:3100 node scripts/pwa-check.mjs
 * 1. SW installs and controls the page.
 * 2. A changed sw.js waits (no auto skipWaiting) → "new version" toast → one reload.
 * 3. Offline reload still boots and shows the last-known banner.
 * 4. Install prompt appears only after engagement.
 */
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const SW = path.join(ROOT, 'dist', 'sw.js');
const shots = path.join(ROOT, 'docs', 'screenshots', 'v22');
const ok = (m) => console.log('✓', m);
const fail = (m) => {
  console.error('✗', m);
  process.exitCode = 1;
};

const original = await readFile(SW, 'utf8');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem('fw_map_welcome_v2', 'true'));
try {
  await page.goto(`${BASE}/`);
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, undefined, { timeout: 30000 }).catch(async () => {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, undefined, { timeout: 30000 });
  });
  ok('service worker controls the page');

  // 2 — publish a "new build" of the SW
  await writeFile(SW, original + `\n// build ${Date.now()}\n`);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
  const toast = page.getByText(/Шинэ хувилбар бэлэн|A new version is ready/);
  await toast.waitFor({ timeout: 20000 });
  const waiting = await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => Boolean(r?.waiting)));
  waiting ? ok('new SW is WAITING (not auto-activated)') : fail('new SW did not wait');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, 'after-pwa-update-toast.png') });
  const nav = page.waitForEvent('framenavigated', { timeout: 15000 });
  await page.getByRole('button', { name: /Шинэчлэх|Refresh/ }).click();
  await nav;
  await page.waitForLoadState('load');
  const after = await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => ({ waiting: Boolean(r?.waiting), active: Boolean(r?.active) })));
  !after.waiting && after.active ? ok('refresh activated the new SW and reloaded once') : fail(`after refresh: ${JSON.stringify(after)}`);

  // 3 — offline
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByText(/Офлайн|Offline/).first().waitFor({ timeout: 15000 });
  ok('offline reload boots from cache and shows the offline banner');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, 'after-pwa-offline.png') });
  await ctx.setOffline(false);

  // 4 — install prompt gated on engagement (synthetic beforeinstallprompt; headless never fires one)
  await page.reload();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt');
    Object.assign(e, { prompt: () => Promise.resolve(), userChoice: Promise.resolve({ outcome: 'dismissed', platform: 'web' }) });
    window.dispatchEvent(e);
  });
  await page.waitForTimeout(500);
  const before = await page.getByText(/FIREWATCH-ийг утсандаа суулгах|Install FIREWATCH/).count();
  before === 0 ? ok('no install prompt before engagement') : fail('install prompt shown too early');
  await page.evaluate(() => window.dispatchEvent(new Event('fw-engaged')));
  await page.getByText(/FIREWATCH-ийг утсандаа суулгах|Install FIREWATCH/).waitFor({ timeout: 5000 });
  ok('install prompt appears after engagement');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, 'after-pwa-install.png') });
} finally {
  await writeFile(SW, original);
  await browser.close();
}

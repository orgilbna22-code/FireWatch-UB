#!/usr/bin/env node
/**
 * Lighthouse against the PRODUCTION build (uses your installed Chrome, headless).
 *   npm run build && PORT=3100 npm run start:prod      (another terminal)
 *   node scripts/lighthouse.mjs [outDir]                (BASE_URL defaults to http://localhost:3100)
 *   ONLY=landing-mobile node scripts/lighthouse.mjs     (one run)
 * Needs `npx lighthouse` (downloaded on first run). Writes <name>.report.json/.html
 * and prints a summary table.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const OUT = path.resolve(process.argv[2] ?? 'lighthouse-reports');
const ONLY = process.env.ONLY;
mkdirSync(OUT, { recursive: true });

const runs = [
  { name: 'landing-mobile', url: `${BASE}/`, preset: null },
  { name: 'landing-desktop', url: `${BASE}/`, preset: 'desktop' },
  { name: 'map-mobile', url: `${BASE}/#map`, preset: null },
  { name: 'map-desktop', url: `${BASE}/#map`, preset: 'desktop' },
];

const rows = [];
for (const r of runs.filter((x) => !ONLY || x.name === ONLY)) {
  const base = path.join(OUT, r.name);
  const args = [
    '-y',
    'lighthouse@12.8.2',
    r.url,
    '--quiet',
    '--chrome-flags="--headless=new"',
    '--output=json',
    '--output=html',
    `--output-path="${base}"`,
  ];
  if (r.preset) args.push(`--preset=${r.preset}`);
  console.log(`→ ${r.name}`);
  // One command string (args are our own constants) — avoids Node's DEP0190 warning for args+shell.
  const res = spawnSync(['npx', ...args].join(' '), { stdio: 'inherit', shell: true, timeout: 300000 });
  if (res.status !== 0) {
    console.error('✗', r.name, 'exit', res.status);
    continue;
  }
  const j = JSON.parse(readFileSync(`${base}.report.json`, 'utf8'));
  const c = j.categories;
  const a = j.audits;
  rows.push({
    run: r.name,
    perf: Math.round(c.performance.score * 100),
    a11y: Math.round(c.accessibility.score * 100),
    bp: Math.round(c['best-practices'].score * 100),
    seo: Math.round(c.seo.score * 100),
    FCP: a['first-contentful-paint'].displayValue,
    LCP: a['largest-contentful-paint'].displayValue,
    TBT: a['total-blocking-time'].displayValue,
    CLS: a['cumulative-layout-shift'].displayValue,
    SI: a['speed-index'].displayValue,
  });
}
console.table(rows);

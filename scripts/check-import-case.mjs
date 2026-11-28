#!/usr/bin/env node
/**
 * Finds relative imports whose letter case does not match the file names that
 * git actually stores. Windows/macOS ignore case, Linux (Render, CI) does not,
 * so such an import builds locally and fails in deployment.
 *   node scripts/check-import-case.mjs
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
const exact = new Set(tracked);
const lower = new Map(tracked.map((f) => [f.toLowerCase(), f]));
const EXTS = ['', '.ts', '.tsx', '.js', '.mjs', '.jsx', '.json', '.css', '/index.ts', '/index.tsx', '/index.js'];
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)|import\s*['"](\.{1,2}\/[^'"]+)['"]|src=["'](\/src\/[^"']+)["']/g;

let problems = 0;
for (const file of tracked.filter((f) => /\.(tsx?|jsx?|mjs|html)$/.test(f) && !f.startsWith('node_modules/'))) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(IMPORT)) {
    const spec = (m[1] ?? m[2] ?? m[3] ?? m[4]).split('?')[0];
    const base = spec.startsWith('/src/') ? spec.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
    if (/^(dist|dist-server)\//.test(base)) continue; // build outputs, created by npm run build
    const hitExact = EXTS.some((e) => exact.has(base + e));
    if (hitExact) continue;
    const ci = EXTS.map((e) => lower.get((base + e).toLowerCase())).find(Boolean);
    if (ci) {
      problems++;
      console.log(`✗ ${file}: '${spec}' → git has '${ci}' (case differs)`);
    } else if (!/\.(css)$/.test(spec)) {
      problems++;
      console.log(`? ${file}: '${spec}' → not tracked in git at all`);
    }
  }
}
console.log(problems ? `\n${problems} problem(s)` : '✓ all relative imports match git file names exactly');
process.exitCode = problems ? 1 : 0;

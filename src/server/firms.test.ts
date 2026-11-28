import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchFirmsHotspots, parseFirmsCsv } from './firms';

const CSV = `latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight
47.9123,106.9876,330.1,0.4,0.4,2026-11-26,0512,N,VIIRS,n,2.0NRT,280.2,4.5,D
bad,row
47.80,107.20,340.0,0.4,0.4,2026-11-26,1830,N,VIIRS,h,2.0NRT,281.0,12.1,N`;

test('parseFirmsCsv keeps valid rows and skips malformed ones', () => {
  const rows = parseFirmsCsv(CSV);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].lat, 47.9123);
  assert.equal(rows[1].frp, 12.1);
  assert.equal(rows[1].daynight, 'N');
});

test('fetchFirmsHotspots reports "not configured" without a key and never calls the network', async () => {
  let called = false;
  const res = await fetchFirmsHotspots(undefined, (async () => {
    called = true;
    return new Response('');
  }) as typeof fetch);
  assert.equal(res.configured, false);
  assert.equal(called, false);
});

test('fetchFirmsHotspots parses a successful response and keeps the key out of the result', async () => {
  const res = await fetchFirmsHotspots('SECRET_KEY', (async () => new Response(CSV, { status: 200 })) as typeof fetch);
  assert.equal(res.configured, true);
  assert.equal(res.hotspots.length, 2);
  assert.ok(!JSON.stringify(res).includes('SECRET_KEY'));
});

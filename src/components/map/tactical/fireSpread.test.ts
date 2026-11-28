import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BurnState, FireSpreadSim, fuelFactor, type SimBuilding } from './fireSpread';

/** 15×15 grid of small ger-sized plots, 22 m apart, centred on the origin. */
function gerGrid(): SimBuilding[] {
  const out: SimBuilding[] = [];
  const lat0 = 47.95;
  const lng0 = 106.9;
  const dLat = 22 / 111_320;
  const dLng = 22 / (111_320 * Math.cos((lat0 * Math.PI) / 180));
  let id = 0;
  for (let i = -7; i <= 7; i++) {
    for (let j = -7; j <= 7; j++) {
      out.push({ id: id++, lng: lng0 + j * dLng, lat: lat0 + i * dLat, areaM2: 40, heightM: 3 });
    }
  }
  return out;
}

test('fuelFactor ranks gers > mid-size > tall concrete', () => {
  assert.ok(fuelFactor({ areaM2: 40, heightM: 3 }) > fuelFactor({ areaM2: 200, heightM: 6 }));
  assert.ok(fuelFactor({ areaM2: 200, heightM: 6 }) > fuelFactor({ areaM2: 900, heightM: 30 }));
});

test('simulation is deterministic for the same seed and inputs', () => {
  const run = () => {
    const sim = new FireSpreadSim(gerGrid(), [106.9, 47.95], { windSpeedKmh: 20, windFromDeg: 270, seed: 42 });
    for (let t = 0; t < 25; t++) sim.step();
    return Array.from(sim.state).join('');
  };
  assert.equal(run(), run());
});

test('fire spreads further downwind than upwind (wind from the west → spreads east)', () => {
  const b = gerGrid();
  const sim = new FireSpreadSim(b, [106.9, 47.95], { windSpeedKmh: 35, windFromDeg: 270, seed: 7 });
  for (let t = 0; t < 30; t++) sim.step();
  let east = 0;
  let west = 0;
  b.forEach((bb, i) => {
    if (sim.state[i] === BurnState.Unburnt) return;
    if (bb.lng > 106.9 + 1e-9) east += 1;
    else if (bb.lng < 106.9 - 1e-9) west += 1;
  });
  assert.ok(east > west, `east=${east} west=${west}`);
});

test('burning buildings burn out and the snapshot counts are consistent', () => {
  const sim = new FireSpreadSim(gerGrid(), [106.9, 47.95], { windSpeedKmh: 10, windFromDeg: 0, burnTicks: 3 });
  let snap = sim.snapshot();
  assert.equal(snap.burning, 1);
  for (let t = 0; t < 10; t++) snap = sim.step();
  assert.ok(snap.burnt > 0);
  const affected = Array.from(sim.state).filter((s) => s !== 0).length;
  assert.equal(snap.burning + snap.burnt, affected);
  assert.ok(snap.frontM >= 0);
});

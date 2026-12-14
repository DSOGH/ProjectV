import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDRY, FOUNDRY_MID } from '../config/maps/foundry';
import { compileMap } from '../sim/MapCompile';
import { NavGraph } from '../ai/NavGraph';
import { longestSightlines, measureMap } from '../ai/MapMetrics';

// Modern 5v5 tactical-shooter proportions (seconds of running at 5.4 m/s through the nav graph).
const nav = new NavGraph(compileMap(FOUNDRY));
const m = measureMap(FOUNDRY, nav, FOUNDRY_MID);

const inRange = (v: number, lo: number, hi: number, what: string) => assert.ok(v >= lo && v <= hi, `${what} = ${v.toFixed(1)} not in [${lo}, ${hi}]`);

test('foundry pacing: attacker spawn to each site ~20 s', () => {
  for (const [id, t] of Object.entries(m.atkToSite)) inRange(t, 18.5, 25, `atk→${id}`);
});

test('foundry pacing: mid to either site 8-10 s, defender rotation 15-20 s', () => {
  for (const [id, t] of Object.entries(m.midToSite)) inRange(t, 7.5, 10.5, `mid→${id}`);
  inRange(m.rotate, 15, 20, 'A↔B rotation');
  for (const [id, t] of Object.entries(m.defToSite)) inRange(t, 6, 11, `def→${id}`);
});

test('foundry sites are 18-25 m across', () => {
  for (const [id, s] of Object.entries(m.siteSize)) inRange(s, 18, 25, `site ${id}`);
});

test('foundry sightlines: fights at short range, long lines are rare and capped', () => {
  const all = longestSightlines(nav, FOUNDRY.spawns.atk.center, 1e6);
  const p99 = all[Math.floor(all.length * 0.01)];
  const over40 = all.filter((d) => d > 40).length / all.length;
  assert.ok(p99 <= 35, `99th percentile sightline ${p99.toFixed(1)} m`);
  assert.ok(over40 < 0.005, `${(over40 * 100).toFixed(2)}% of sightlines exceed 40 m`);
  assert.ok(all[0] <= 50, `longest sightline ${all[0].toFixed(1)} m`);
});

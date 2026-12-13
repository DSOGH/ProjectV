import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChargeSim, type ChargeEvent } from '../sim/Charge';
import { TIMINGS, chargeBeepInterval } from '../config/timings';

function hold(c: ChargeSim, kind: 'plant' | 'defuse', seconds: number, holding = true): ChargeEvent[] {
  const out: ChargeEvent[] = [];
  const dt = 1 / 60;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    if (kind === 'plant') c.tickPlant(holding, dt, out);
    else c.tickDefuse(holding, dt, out);
  }
  return out;
}

test('plant takes 4 s with two beep stages; releasing resets', () => {
  const c = new ChargeSim();
  let ev = hold(c, 'plant', 3.9);
  assert.equal(c.planted, false);
  assert.deepEqual(ev.filter((e) => e.type === 'plantStage').map((e) => (e as { stage: number }).stage), [1, 2]);
  hold(c, 'plant', 0.1, false);
  assert.equal(c.plantProgress, 0);
  ev = hold(c, 'plant', TIMINGS.plant + 0.02);
  assert.equal(c.planted, true);
  assert.ok(ev.some((e) => e.type === 'planted'));
  assert.equal(c.timer, TIMINGS.charge);
});

function planted(): ChargeSim {
  const c = new ChargeSim();
  hold(c, 'plant', TIMINGS.plant + 0.05);
  return c;
}

test('defuse takes 7 s', () => {
  const c = planted();
  hold(c, 'defuse', 6.9);
  assert.equal(c.defused, false);
  const ev = hold(c, 'defuse', 0.15);
  assert.equal(c.defused, true);
  assert.ok(ev.some((e) => e.type === 'defused'));
});

test('defuse checkpoint at 3.5 s is permanent', () => {
  const c = planted();
  hold(c, 'defuse', 3.0);
  hold(c, 'defuse', 0.1, false);
  assert.equal(c.defuseProgress, 0, 'before checkpoint, release resets fully');
  const ev = hold(c, 'defuse', 3.6);
  assert.ok(ev.some((e) => e.type === 'defuseCheckpoint'));
  hold(c, 'defuse', 0.1, false);
  assert.equal(c.defuseProgress, TIMINGS.defuseCheckpoint);
  hold(c, 'defuse', 3.4);
  assert.equal(c.defused, false);
  hold(c, 'defuse', 0.15);
  assert.equal(c.defused, true, 'resumed from checkpoint: 3.5 + 3.5 s');
});

test('countdown beeps accelerate and detonation fires at 0', () => {
  assert.equal(chargeBeepInterval(30), 1);
  assert.equal(chargeBeepInterval(15), 0.5);
  assert.equal(chargeBeepInterval(8), 0.25);
  assert.equal(chargeBeepInterval(3), 0.125);
  const c = planted();
  const out: ChargeEvent[] = [];
  const dt = 1 / 60;
  let beepsFirst10 = 0;
  for (let t = 0; t < 10; t += dt) c.tickTimer(dt, out);
  beepsFirst10 = out.filter((e) => e.type === 'beep').length;
  out.length = 0;
  for (let t = 0; t < 34.9; t += dt) c.tickTimer(dt, out);
  const lastBeeps = out.filter((e) => e.type === 'beep').length;
  assert.ok(beepsFirst10 >= 9 && beepsFirst10 <= 10, `1 Hz early, got ${beepsFirst10}`);
  assert.ok(lastBeeps > beepsFirst10 * 4, 'faster beeps late');
  out.length = 0;
  for (let t = 0; t < 0.5; t += dt) c.tickTimer(dt, out);
  assert.ok(out.some((e) => e.type === 'detonate'));
  assert.equal(c.detonated, true);
});

test('cannot defuse after detonation', () => {
  const c = planted();
  const out: ChargeEvent[] = [];
  c.tickTimer(100, out);
  hold(c, 'defuse', 8);
  assert.equal(c.defused, false);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../config/weapons';
import { applySpread, computeSpread } from '../sim/Spread';
import { recoilAt, recoverSpray } from '../sim/Recoil';
import { Rng, DEG } from '../sim/math';

const still = { hSpeed: 0, runSpeed: 5.4, airborne: false, crouching: false, ads: false, spray: 0 };

test('first shot at rest is perfectly accurate; follow-up shots use base error', () => {
  assert.equal(computeSpread(WEAPONS.ironclad, still), 0);
  assert.equal(computeSpread(WEAPONS.pike, still), 0);
  assert.equal(computeSpread(WEAPONS.ironclad, { ...still, spray: 1 }), WEAPONS.ironclad.spread.base);
  assert.ok(computeSpread(WEAPONS.scatter, still) > 0, 'shotgun pellets still spread');
});

test('movement error scales with current speed; walking is about a third of running', () => {
  const run = computeSpread(WEAPONS.ironclad, { ...still, hSpeed: 5.4 });
  const walk = computeSpread(WEAPONS.ironclad, { ...still, hSpeed: 2.9 });
  const base = WEAPONS.ironclad.spread.base;
  const runExtra = run - base;
  const walkExtra = walk - base;
  assert.ok(runExtra > 3);
  const ratio = walkExtra / runExtra;
  assert.ok(ratio > 0.25 && ratio < 0.45, `walk/run ratio ${ratio}`);
});

test('counter-strafe: almost-stopped velocity gives first-shot accuracy', () => {
  assert.equal(computeSpread(WEAPONS.halcyon, { ...still, hSpeed: 0.5 }), 0);
});

test('jump, crouch and ADS modifiers', () => {
  const base = computeSpread(WEAPONS.ironclad, { ...still, spray: 1 });
  assert.ok(computeSpread(WEAPONS.ironclad, { ...still, airborne: true }) > base + 6);
  assert.ok(computeSpread(WEAPONS.ironclad, { ...still, spray: 1, crouching: true }) < base);
  assert.ok(computeSpread(WEAPONS.ironclad, { ...still, spray: 1, ads: true }) < base);
  assert.equal(computeSpread(WEAPONS.longbow, { ...still, ads: true }), 0, 'scoped sniper is perfect');
});

test('spray grows error but is capped', () => {
  const s5 = computeSpread(WEAPONS.ironclad, { ...still, spray: 6 });
  const s50 = computeSpread(WEAPONS.ironclad, { ...still, spray: 50 });
  assert.ok(s5 > WEAPONS.ironclad.spread.base);
  assert.equal(s50, WEAPONS.ironclad.spread.base + WEAPONS.ironclad.spread.sprayMax);
});

test('applySpread stays within the cone and is deterministic for a seed', () => {
  const dir = { x: 0, y: 0, z: -1 };
  const out = { x: 0, y: 0, z: 0 };
  const rng = new Rng(42);
  for (let i = 0; i < 500; i++) {
    applySpread(dir, 2, rng, out);
    const ang = Math.acos(Math.min(1, -out.z)) / DEG;
    assert.ok(ang <= 2.0001, `angle ${ang}`);
    assert.ok(Math.abs(Math.hypot(out.x, out.y, out.z) - 1) < 1e-9);
  }
  const a = applySpread(dir, 3, new Rng(7), { x: 0, y: 0, z: 0 });
  const b = applySpread(dir, 3, new Rng(7), { x: 0, y: 0, z: 0 });
  assert.deepEqual(a, b);
});

test('recoil pattern: zero on first shot, climbs, then sways; deterministic', () => {
  const def = WEAPONS.ironclad;
  const p0 = recoilAt(def, 0);
  assert.equal(p0.pitch, 0);
  assert.equal(Math.abs(p0.yaw), 0);
  const p3 = recoilAt(def, 3);
  const p6 = recoilAt(def, 6);
  assert.ok(p6.pitch > p3.pitch && p3.pitch > 0);
  const yaws = [8, 10, 12, 14].map((i) => recoilAt(def, i).yaw);
  assert.ok(Math.max(...yaws) - Math.min(...yaws) > 0.5, 'horizontal sway after climb');
  assert.deepEqual(recoilAt(def, 9), recoilAt(def, 9));
});

test('recoil recovery waits for the delay, then reduces spray', () => {
  const def = WEAPONS.halcyon;
  assert.equal(recoverSpray(def, 5, def.recoil.recoveryDelay / 2, 0.1), 5);
  const r = recoverSpray(def, 5, def.recoil.recoveryDelay + 0.01, 0.1);
  assert.ok(r < 5);
  assert.equal(recoverSpray(def, 0.1, 1, 1), 0);
});

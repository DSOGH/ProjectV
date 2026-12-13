import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../config/weapons';
import { applyDamage, damageFor, shotsToKill } from '../sim/Damage';

test('exact damage values per spec table', () => {
  assert.equal(damageFor(WEAPONS.pike, 'head', 5), 78);
  assert.equal(damageFor(WEAPONS.pike, 'body', 5), 26);
  assert.equal(damageFor(WEAPONS.pike, 'leg', 5), 22);
  assert.equal(damageFor(WEAPONS.ironclad, 'head', 80), 160, 'Ironclad has no falloff');
  assert.equal(damageFor(WEAPONS.ironclad, 'body', 80), 40);
  assert.equal(damageFor(WEAPONS.ironclad, 'leg', 2), 34);
  assert.equal(damageFor(WEAPONS.longbow, 'body', 50), 150);
  assert.equal(damageFor(WEAPONS.marshal, 'head', 10), 159);
  assert.equal(damageFor(WEAPONS.warden, 'body', 10), 65);
});

test('Halcyon falls off at 15 m', () => {
  assert.equal(damageFor(WEAPONS.halcyon, 'head', 14.9), 156);
  assert.equal(damageFor(WEAPONS.halcyon, 'head', 15), 140);
  assert.equal(damageFor(WEAPONS.halcyon, 'body', 20), 35);
  assert.equal(damageFor(WEAPONS.halcyon, 'leg', 20), 29);
});

test('Pike falls off beyond 30 m', () => {
  assert.ok(damageFor(WEAPONS.pike, 'head', 31) < 78);
});

test('shield absorbs first, overflow goes to health', () => {
  const v = { health: 100, shield: 50 };
  const r = applyDamage(v, 40);
  assert.deepEqual(v, { health: 100, shield: 10 });
  assert.equal(r.shieldDamage, 40);
  const r2 = applyDamage(v, 40);
  assert.equal(r2.shieldDamage, 10);
  assert.equal(r2.healthDamage, 30);
  assert.equal(v.health, 70);
  assert.equal(r2.killed, false);
});

test('Ironclad one-taps a heavy-shielded head; damage is clamped to remaining HP', () => {
  const v = { health: 100, shield: 50 };
  const r = applyDamage(v, 160);
  assert.equal(r.killed, true);
  assert.equal(r.dealt, 150);
  assert.equal(v.health, 0);
});

test('shots-to-kill sanity', () => {
  assert.equal(shotsToKill(WEAPONS.ironclad, 'body', 10, 50), 4);
  assert.equal(shotsToKill(WEAPONS.halcyon, 'head', 10, 50), 1);
  assert.equal(shotsToKill(WEAPONS.halcyon, 'head', 20, 50), 2);
  assert.equal(shotsToKill(WEAPONS.longbow, 'body', 30, 50), 1);
});

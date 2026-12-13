import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Economy } from '../sim/Economy';
import { ECONOMY } from '../config/economy';

const teams = [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]] as const;

function fresh(): Economy {
  const e = new Economy();
  for (const id of [...teams[0], ...teams[1]]) e.register(id);
  return e;
}

test('starting credits are 800', () => {
  const e = fresh();
  assert.equal(e.get(1), 800);
  assert.equal(e.get(10), 800);
});

test('win pays 3000, loss streak pays 1900 / 2400 / 2900 and caps', () => {
  const e = fresh();
  e.onRoundEnd(0, teams);
  assert.equal(e.get(1), 800 + 3000);
  assert.equal(e.get(6), 800 + 1900);
  e.onRoundEnd(0, teams);
  assert.equal(e.get(6), 800 + 1900 + 2400);
  e.onRoundEnd(0, teams);
  assert.equal(e.get(6), 800 + 1900 + 2400 + 2900);
  e.onRoundEnd(0, teams);
  assert.equal(e.get(6), ECONOMY.cap, 'capped at 9000');
  assert.equal(e.lossStreak[1], 4);
  assert.equal(e.lossBonusFor(4), 2900);
});

test('loss streak resets on a win', () => {
  const e = fresh();
  e.onRoundEnd(0, teams);
  e.onRoundEnd(0, teams);
  assert.equal(e.lossStreak[1], 2);
  e.onRoundEnd(1, teams);
  assert.equal(e.lossStreak[1], 0);
  assert.equal(e.lossStreak[0], 1);
  e.set(6, 0);
  const before = e.get(6);
  e.onRoundEnd(0, teams);
  assert.equal(e.get(6) - before, 1900, 'streak restarted at first tier');
});

test('kill +200 and team-wide plant +300', () => {
  const e = fresh();
  e.onKill(3);
  assert.equal(e.get(3), 1000);
  e.onPlant(teams[0]);
  assert.equal(e.get(1), 1100);
  assert.equal(e.get(3), 1300);
  assert.equal(e.get(6), 800);
});

test('credits never exceed the 9000 cap', () => {
  const e = fresh();
  e.add(1, 20000);
  assert.equal(e.get(1), 9000);
  e.onKill(1);
  assert.equal(e.get(1), 9000);
});

test('spend fails without enough credits and refunds restore', () => {
  const e = fresh();
  assert.equal(e.spend(1, 900), false);
  assert.equal(e.get(1), 800);
  assert.equal(e.spend(1, 400), true);
  assert.equal(e.get(1), 400);
  e.refund(1, 400);
  assert.equal(e.get(1), 800);
});

test('halftime resets credits and streaks; overtime sets 5000', () => {
  const e = fresh();
  e.onRoundEnd(1, teams);
  e.resetForHalf([...teams[0], ...teams[1]]);
  assert.equal(e.get(1), 800);
  assert.equal(e.get(6), 800);
  assert.deepEqual(e.lossStreak, [0, 0]);
  e.setOvertime([...teams[0], ...teams[1]]);
  assert.equal(e.get(4), 5000);
});

test('infinite credits mode never runs out', () => {
  const e = fresh();
  e.infinite = true;
  assert.equal(e.spend(1, 4700), true);
  assert.equal(e.get(1), 9000);
});

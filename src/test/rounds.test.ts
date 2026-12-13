import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoundStateMachine, type RoundEvent } from '../sim/RoundStateMachine';
import { MODES, TIMINGS } from '../config/timings';

function run(rsm: RoundStateMachine, seconds: number, step = 0.25): RoundEvent[] {
  const all: RoundEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += step) all.push(...rsm.update(step));
  return all;
}

test('BUY lasts 30 s then LIVE lasts 100 s', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  assert.equal(rsm.phase, 'BUY');
  run(rsm, 29.75);
  assert.equal(rsm.phase, 'BUY');
  run(rsm, 0.25);
  assert.equal(rsm.phase, 'LIVE');
  assert.equal(rsm.timer, TIMINGS.round);
});

test('time expiry gives the round to defenders', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  run(rsm, TIMINGS.buy + TIMINGS.round);
  assert.equal(rsm.phase, 'END');
  assert.equal(rsm.lastResult?.reason, 'time');
  assert.equal(rsm.lastResult?.winner, 1);
  assert.deepEqual(rsm.score, [0, 1]);
});

test('plant only works while LIVE and switches to a 45 s charge timer', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  assert.equal(rsm.plant().length, 0, 'cannot plant in buy phase');
  rsm.skipBuy();
  rsm.update(0.01);
  assert.equal(rsm.phase, 'LIVE');
  rsm.plant();
  assert.equal(rsm.phase, 'PLANTED');
  assert.equal(rsm.timer, TIMINGS.charge);
  const ev = run(rsm, TIMINGS.charge);
  assert.ok(ev.some((e) => e.type === 'detonate'));
  assert.equal(rsm.lastResult?.reason, 'detonated');
  assert.equal(rsm.lastResult?.winner, 0);
});

test('attackers wiped after plant does not end the round; defenders wiped does', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  rsm.skipBuy();
  rsm.update(0.01);
  rsm.plant();
  assert.equal(rsm.teamEliminated(0).length, 0);
  assert.equal(rsm.phase, 'PLANTED');
  rsm.teamEliminated(1);
  assert.equal(rsm.phase, 'END');
  assert.equal(rsm.lastResult?.winner, 0);
});

test('defuse gives defenders the round', () => {
  const rsm = new RoundStateMachine(MODES.standard, 1);
  rsm.skipBuy();
  rsm.update(0.01);
  rsm.plant();
  rsm.defused();
  assert.equal(rsm.lastResult?.winner, 0);
  assert.equal(rsm.lastResult?.reason, 'defused');
});

test('eliminating attackers before plant gives defenders the round', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  rsm.skipBuy();
  rsm.update(0.01);
  rsm.teamEliminated(0);
  assert.equal(rsm.lastResult?.winner, 1);
  assert.equal(rsm.lastResult?.reason, 'eliminated');
});

function playRound(rsm: RoundStateMachine, winner: 0 | 1): RoundEvent[] {
  const ev: RoundEvent[] = [];
  rsm.skipBuy();
  ev.push(...rsm.update(0.01));
  ev.push(...rsm.teamEliminated(winner === 0 ? 1 : 0));
  ev.push(...run(rsm, TIMINGS.end));
  if (rsm.phase === 'HALFTIME') ev.push(...run(rsm, TIMINGS.halftime));
  return ev;
}

test('sides swap after round 12 with a halftime phase', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  for (let i = 0; i < 11; i++) playRound(rsm, i % 2 === 0 ? 0 : 1);
  assert.equal(rsm.attackers, 0);
  const ev = playRound(rsm, 0);
  assert.ok(ev.some((e) => e.type === 'halftime'));
  assert.ok(ev.some((e) => e.type === 'sideSwap'));
  assert.equal(rsm.attackers, 1);
  assert.equal(rsm.round, 13);
  assert.equal(rsm.phase, 'BUY');
});

test('first to 13 wins the match', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  let ev: RoundEvent[] = [];
  for (let i = 0; i < 13; i++) ev = playRound(rsm, 0);
  assert.equal(rsm.phase, 'MATCH_END');
  assert.equal(rsm.matchWinner, 0);
  assert.ok(ev.some((e) => e.type === 'matchEnd'));
});

test('overtime at 12-12 needs a two-round lead and alternates sides', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  for (let i = 0; i < 24; i++) playRound(rsm, i < 12 ? (i % 2 === 0 ? 0 : 1) : i % 2 === 0 ? 1 : 0);
  assert.deepEqual(rsm.score, [12, 12]);
  assert.equal(rsm.overtime, true);
  assert.equal(rsm.phase, 'BUY');
  const attackersBefore = rsm.attackers;
  playRound(rsm, 0);
  assert.equal(rsm.phase, 'BUY', '13-12 is not a win in overtime');
  assert.notEqual(rsm.attackers, attackersBefore, 'sides swap each overtime round');
  playRound(rsm, 0);
  assert.equal(rsm.phase, 'MATCH_END');
  assert.equal(rsm.matchWinner, 0);
});

test('swiftplay: first to 5, swap after round 4', () => {
  const rsm = new RoundStateMachine(MODES.swiftplay, 1);
  for (let i = 0; i < 4; i++) playRound(rsm, 1);
  assert.equal(rsm.attackers, 0);
  playRound(rsm, 1);
  assert.equal(rsm.phase, 'MATCH_END');
  assert.equal(rsm.matchWinner, 1);
});

test('timer edge: a huge dt cannot skip phases', () => {
  const rsm = new RoundStateMachine(MODES.standard, 0);
  rsm.update(1000);
  assert.equal(rsm.phase, 'LIVE', 'only one transition per update');
  rsm.update(1000);
  assert.equal(rsm.phase, 'END');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../sim/Match';
import { MAPS } from '../config/maps';

test('headless 5v5 bot match plays full rounds end to end', () => {
  const m = new Match({ map: MAPS[0], mode: 'swiftplay', difficulty: 'hard', infiniteCredits: false, infiniteAmmo: false, playerName: 'P', withPlayer: false, seed: 7, playerStartsAttack: true });
  const reasons: string[] = [];
  let kills = 0;
  let plants = 0;
  for (let i = 0; i < 60 * 60 * 20 && m.rsm.phase !== 'MATCH_END'; i++) {
    m.step(1 / 60);
    for (const e of m.drainEvents()) {
      if (e.type === 'roundEnd') reasons.push(e.result.reason);
      if (e.type === 'kill') kills++;
      if (e.type === 'planted') plants++;
    }
  }
  console.log('reasons', reasons.join(','), 'kills', kills, 'plants', plants, 'score', m.rsm.score.join('-'));
  assert.ok(reasons.length >= 5, 'several rounds completed');
  assert.ok(kills > 10, 'bots fight');
  assert.equal(m.rsm.phase, 'MATCH_END');
});

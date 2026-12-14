import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVE } from '../config/movement';
import { WEAPONS } from '../config/weapons';
import { Actor, makeWeapon } from '../sim/Actor';
import type { Body, CollisionWorld } from '../sim/Collision';
import { applyTag, landingFactor, stepMovement, type MoveEvents } from '../sim/Movement';
import { recoilAt, TIGHT_CLIMB } from '../sim/Recoil';
import { computeSpread, STOP_FRAC } from '../sim/Spread';

/** Flat infinite floor at y = 0: enough to exercise the movement model in isolation. */
const flat = {
  isFree: () => true,
  moveBody(b: Body, dt: number) {
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt;
    if (b.y <= 0) {
      b.y = 0;
      b.vy = 0;
      b.onGround = true;
    } else b.onGround = false;
  },
} as unknown as CollisionWorld;

const noEv: MoveEvents = { onJump: () => undefined, onLand: () => undefined, onFootstep: () => undefined };
const DT = 1 / 60;

function rifleman(): Actor {
  const a = new Actor(1, 'T', 0, true);
  a.weapons.primary = makeWeapon('ironclad');
  a.slot = 'primary';
  a.yaw = 0;
  return a;
}

function runFor(a: Actor, seconds: number, moveR: number, steps?: { onStep: (t: number) => boolean }): number {
  a.input.moveR = moveR;
  let t = 0;
  while (t < seconds - 1e-9) {
    stepMovement(a, flat, DT, noEv, false);
    t += DT;
    if (steps && steps.onStep(t)) return t;
  }
  return t;
}

const spreadOf = (a: Actor) =>
  computeSpread(a.weapon.def, { hSpeed: a.hSpeed, runSpeed: MOVE.run, airborne: !a.body.onGround, crouching: a.crouchT > 0.5, ads: false, spray: a.spray, landing: landingFactor(a) });

test('speeds: run / walk / crouch top speeds', () => {
  const a = new Actor(1, 'T', 0, true); // pistol, moveMult 1
  runFor(a, 1, 1);
  assert.ok(Math.abs(a.hSpeed - MOVE.run) < 1e-6, `run ${a.hSpeed}`);
  a.input.walk = true;
  runFor(a, 1, 1);
  assert.ok(Math.abs(a.hSpeed - 3) < 1e-6, `walk ${a.hSpeed}`);
  a.input.walk = false;
  a.input.crouch = true;
  runFor(a, 1, 1);
  assert.ok(Math.abs(a.hSpeed - 2) < 1e-6, `crouch ${a.hSpeed}`);
});

test('counter-strafe: full accuracy within 0.1 s, faster than releasing the key', () => {
  const a = rifleman();
  runFor(a, 1, 1);
  assert.ok(computeSpread(a.weapon.def, { hSpeed: a.hSpeed, runSpeed: MOVE.run, airborne: false, crouching: false, ads: false, spray: 0 }) > 4, 'running is very inaccurate');
  // Tap the opposite key until accuracy returns.
  const tCounter = runFor(a, 1, -1, { onStep: () => spreadOf(a) === 0 });
  assert.ok(tCounter <= 0.1, `counter-strafe took ${tCounter.toFixed(3)} s`);
  assert.ok(a.hSpeed < MOVE.run * STOP_FRAC);

  const b = rifleman();
  runFor(b, 1, 1);
  const tRelease = runFor(b, 1, 0, { onStep: () => spreadOf(b) === 0 });
  assert.ok(tRelease > tCounter, `release ${tRelease.toFixed(3)} vs counter ${tCounter.toFixed(3)}`);
});

test('air strafing is limited and landing is inaccurate', () => {
  const a = rifleman();
  a.input.moveR = 0;
  a.input.jump = true;
  stepMovement(a, flat, DT, noEv, false);
  assert.ok(!a.body.onGround);
  const mid = spreadOf(a);
  // Hold strafe for the whole jump: lateral speed stays far below running speed.
  runFor(a, 0.5, 1, { onStep: () => a.body.onGround });
  assert.ok(Math.abs(a.body.vx) < 1, `air strafe speed ${a.body.vx}`);
  assert.ok(mid > 8, `airborne error ${mid}`);
  runFor(a, 0.4, 0, { onStep: () => a.body.onGround });
  assert.ok(a.body.onGround);
  a.body.vx = a.body.vz = 0;
  assert.ok(spreadOf(a) > 2, 'landing penalty right after touchdown');
  runFor(a, MOVE.landPenalty + 0.05, 0);
  assert.equal(spreadOf(a), 0, 'recovered after the landing window');
});

test('tagging: a hit slows the victim hard for ~0.5 s, then speed recovers', () => {
  const a = rifleman();
  runFor(a, 1, 1);
  const full = a.hSpeed;
  applyTag(a);
  runFor(a, 0.1, 1);
  assert.ok(a.hSpeed < full * 0.5, `tagged speed ${a.hSpeed}`);
  runFor(a, 0.6, 1);
  assert.ok(Math.abs(a.hSpeed - full) < 1e-6, `recovered ${a.hSpeed}`);
  assert.equal(a.tagT, 0);
});

test('first shot vs spray: perfect first bullet, tight opening, then climb and sway', () => {
  for (const id of ['ironclad', 'halcyon'] as const) {
    const def = WEAPONS[id];
    const still = { hSpeed: 0, runSpeed: MOVE.run, airborne: false, crouching: false, ads: false };
    assert.equal(computeSpread(def, { ...still, spray: 0 }), 0, `${id} first bullet`);
    const tight = def.recoil.tightShots ?? 0;
    assert.ok(tight >= 2 && tight <= 3, `${id} keeps bullets 1-${tight + 1} tight`);
    // Bullets 2..tight+1: base error only, and recoil stays within ~0.5 deg of the crosshair.
    for (let k = 1; k <= tight; k++) {
      assert.equal(computeSpread(def, { ...still, spray: k }), def.spread.base);
      assert.ok(recoilAt(def, k).pitch <= def.recoil.climb * TIGHT_CLIMB * tight + 1e-9);
      assert.ok(recoilAt(def, k).pitch < 0.5, `${id} bullet ${k + 1} pitch ${recoilAt(def, k).pitch}`);
    }
    // After the opening the pattern climbs fast and error grows.
    const after = tight + def.recoil.climbShots;
    assert.ok(recoilAt(def, after).pitch > 2.5, `${id} climb ${recoilAt(def, after).pitch}`);
    assert.ok(computeSpread(def, { ...still, spray: after }) > def.spread.base * 2);
    // Then it sways horizontally, deterministically.
    const yaws = [2, 4, 6, 8].map((i) => recoilAt(def, after + i).yaw);
    assert.ok(Math.max(...yaws) - Math.min(...yaws) > 0.8, `${id} sway`);
    assert.deepEqual(recoilAt(def, after + 3), recoilAt(def, after + 3));
    // Crouching tightens the spray; running makes it useless.
    const spray = { ...still, spray: after };
    assert.ok(computeSpread(def, { ...spray, crouching: true }) < computeSpread(def, spray) * 0.8);
    assert.ok(computeSpread(def, { ...still, spray: 0, hSpeed: MOVE.run * def.moveMult }) > 4);
  }
});

test('crosshair code: export/import round trip, validation and error gaps', async () => {
  const { DEFAULT_CROSSHAIR, cloneCrosshair, decodeCrosshair, encodeCrosshair, errorGapPx, sanitizeCrosshair } = await import('../state/crosshair');
  const c = cloneCrosshair(DEFAULT_CROSSHAIR);
  c.color = '#12ABEF';
  c.dot = true;
  c.dotSize = 3;
  c.outer.on = true;
  c.inner.offset = 4.5;
  const code = encodeCrosshair(c);
  assert.match(code, /^PVX1;/);
  assert.deepEqual(decodeCrosshair(code), c);
  assert.throws(() => decodeCrosshair('hello'));
  assert.throws(() => decodeCrosshair('PVX1;cZZZZZZ'));
  // Out-of-range values are clamped instead of breaking the HUD.
  assert.equal(decodeCrosshair('PVX1;cFFFFFF;i1,5,99,0,3,0,1').inner.length, 20);
  assert.equal(sanitizeCrosshair(undefined, '#ff5a4e').color, '#FF5A4E');
  assert.equal(errorGapPx(c.inner, 3, 0, 72, 200), 0, 'inner ignores movement error by default');
  assert.ok(errorGapPx(c.outer, 3, 0, 72, 200) > 5);
});

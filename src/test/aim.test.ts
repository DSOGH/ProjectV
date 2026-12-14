import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Actor, makeWeapon } from '../sim/Actor';
import { CollisionWorld } from '../sim/Collision';
import { newTrace, traceShot } from '../sim/Ballistics';
import { aimAngles, updateWeapon, type WeaponEvents } from '../sim/Weapons';
import { applySpread } from '../sim/Spread';
import { Rng, anglesFromDir, dirFromAngles } from '../sim/math';

const ev: WeaponEvents = { onEquip() {}, onReload() {}, onDryFire() {}, onZoom() {} };

function setup(dist: number) {
  const world = new CollisionWorld();
  world.build();
  const me = new Actor(0, 'me', 0, false);
  const bot = new Actor(1, 'bot', 1, true);
  me.body.x = 0; me.body.y = 0; me.body.z = 0;
  bot.body.x = 0.0; bot.body.y = 0; bot.body.z = -dist;
  me.weapons.primary = makeWeapon('ironclad');
  me.slot = 'primary';
  me.resetWeaponState();
  return { world, me, bot };
}

function aimAtHead(me: Actor, bot: Actor) {
  const headY = bot.body.y + bot.height - 0.16;
  const a = anglesFromDir({ x: bot.body.x - me.body.x, y: headY - me.eyeY, z: bot.body.z - me.body.z });
  me.input.yaw = me.yaw = a.yaw;
  me.input.pitch = me.pitch = a.pitch;
}

test('crosshair ray (camera centre) hits exactly what it points at', () => {
  const { world, me, bot } = setup(20);
  aimAtHead(me, bot);
  const d = dirFromAngles(me.yaw, me.pitch);
  const tr = traceShot(world, [me, bot], me, me.body.x, me.eyeY, me.body.z, d.x, d.y, d.z, 100, 1, newTrace());
  assert.equal(tr.hit?.zone, 'head');
});

test('first shot standing still is pinpoint: 200/200 head hits at 25 m (Ironclad)', () => {
  const { world, me, bot } = setup(25);
  aimAtHead(me, bot);
  const rng = new Rng(3);
  let heads = 0;
  for (let i = 0; i < 200; i++) {
    me.resetWeaponState();
    me.prevFire = false;
    me.input.fire = true;
    const req = updateWeapon(me, 1 / 60, 10 + i, false, ev);
    assert.ok(req, 'fires');
    me.weapon.ammo = me.weapon.def.mag;
    const d = dirFromAngles(req.yaw, req.pitch);
    const s = applySpread(d, req.spread, rng, { x: 0, y: 0, z: 0 });
    const tr = traceShot(world, [me, bot], me, me.body.x, me.eyeY, me.body.z, s.x, s.y, s.z, 100, 1, newTrace());
    if (tr.hit?.zone === 'head') heads++;
  }
  assert.equal(heads, 200);
});

test('every bullet of a spray leaves along the crosshair (view + recoil) at that moment', () => {
  const { me } = setup(10);
  me.input.fire = true;
  me.prevFire = false;
  let t = 0;
  for (let i = 0; i < 40; i++) {
    const before = aimAngles(me, me.yaw, me.pitch, { yaw: 0, pitch: 0 });
    const req = updateWeapon(me, 1 / 60, t, false, ev);
    if (req) {
      assert.ok(Math.abs(req.yaw - before.yaw) < 1e-12 && Math.abs(req.pitch - before.pitch) < 1e-12, `shot ${i}`);
    }
    t += 1 / 60;
  }
});

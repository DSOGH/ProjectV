import { MOVE } from '../config/movement';
import type { Actor } from './Actor';
import type { CollisionWorld } from './Collision';

export interface MoveEvents {
  onJump(a: Actor): void;
  onLand(a: Actor, impact: number): void;
  onFootstep(a: Actor): void;
}

/** Max speed for the actor's current stance and weapon. */
export function maxSpeed(a: Actor): number {
  const base = a.crouchT > 0.5 ? MOVE.crouch : a.input.walk ? MOVE.walk : MOVE.run;
  const zoomSlow = a.weapon.def.category === 'sniper' && a.zoom > 0 ? 0.6 : a.ads ? 0.85 : 1;
  return base * a.weapon.def.moveMult * zoomSlow;
}

/** Applies input to velocity (snappy accel/decel so counter-strafing works) and moves the body. */
export function stepMovement(a: Actor, world: CollisionWorld, dt: number, ev: MoveEvents, frozen: boolean): void {
  const b = a.body;
  const inp = a.input;
  // Crouch with headroom check when standing back up.
  if (inp.crouch) a.crouchT = Math.min(1, a.crouchT + dt * 8);
  else if (a.crouchT > 0) {
    const next = Math.max(0, a.crouchT - dt * 8);
    const h = MOVE.standHeight + (MOVE.crouchHeight - MOVE.standHeight) * next;
    if (world.isFree(b.x - b.halfW, b.y + 0.05, b.z - b.halfW, b.x + b.halfW, b.y + h, b.z + b.halfW)) a.crouchT = next;
  }
  b.height = a.height;

  let wx = 0;
  let wz = 0;
  if (!frozen) {
    const sy = Math.sin(a.yaw);
    const cy = Math.cos(a.yaw);
    // forward = (-sin, -cos), right = (cos, -sin)
    wx = -sy * inp.moveF + cy * inp.moveR;
    wz = -cy * inp.moveF - sy * inp.moveR;
    const l = Math.hypot(wx, wz);
    if (l > 1) {
      wx /= l;
      wz /= l;
    }
  }
  const sp = maxSpeed(a);
  const tx = wx * sp;
  const tz = wz * sp;
  const dvx = tx - b.vx;
  const dvz = tz - b.vz;
  const dl = Math.hypot(dvx, dvz);
  if (dl > 0) {
    let rate: number;
    if (b.onGround) {
      const speeding = tx * b.vx + tz * b.vz >= 0 && Math.hypot(tx, tz) > Math.hypot(b.vx, b.vz);
      rate = speeding ? MOVE.accel : MOVE.decel;
    } else rate = MOVE.airAccel;
    const k = Math.min(1, (rate * dt) / dl);
    b.vx += dvx * k;
    b.vz += dvz * k;
  }

  if (!frozen && inp.jump && b.onGround && a.crouchT < 0.5) {
    b.vy = MOVE.jumpVelocity;
    b.onGround = false;
    ev.onJump(a);
  }
  inp.jump = false;
  const wasGround = b.onGround;
  const fallSpeed = -b.vy;
  b.vy -= MOVE.gravity * dt;
  world.moveBody(b, dt, MOVE.stepHeight);
  if (!b.onGround) a.airTime += dt;
  if (b.onGround && !wasGround) {
    if (a.airTime > 0.25) ev.onLand(a, fallSpeed);
    a.airTime = 0;
  }
  if (b.onGround) {
    const hs = a.hSpeed;
    if (hs > MOVE.footstepSpeed) {
      a.stepAcc += dt;
      if (a.stepAcc >= MOVE.footstepInterval) {
        a.stepAcc = 0;
        ev.onFootstep(a);
      }
    } else a.stepAcc = MOVE.footstepInterval * 0.6;
  }
}

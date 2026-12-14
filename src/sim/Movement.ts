import { MOVE } from '../config/movement';
import type { Actor } from './Actor';
import type { CollisionWorld } from './Collision';

export interface MoveEvents {
  onJump(a: Actor): void;
  onLand(a: Actor, impact: number): void;
  onFootstep(a: Actor): void;
}

/** Speed multiplier from tagging: `tagSlow` right after a hit, back to 1 after `tagDuration`. */
export function tagFactor(a: Actor): number {
  if (a.tagT <= 0) return 1;
  const k = Math.min(1, a.tagT / MOVE.tagDuration);
  return 1 - (1 - MOVE.tagSlow) * k;
}

/** Getting hit tags the victim: a brief, strong slow-down. */
export function applyTag(a: Actor): void {
  a.tagT = MOVE.tagDuration;
}

/** Landing inaccuracy fraction (1 right at touchdown, 0 once recovered). */
export function landingFactor(a: Actor): number {
  return a.landT > 0 ? Math.min(1, a.landT / MOVE.landPenalty) : 0;
}

/** Max speed for the actor's current stance and weapon. */
export function maxSpeed(a: Actor): number {
  const base = a.crouchT > 0.5 ? MOVE.crouch : a.input.walk ? MOVE.walk : MOVE.run;
  const zoomSlow = a.weapon.def.category === 'sniper' && a.zoom > 0 ? 0.6 : a.ads ? 0.85 : 1;
  return base * a.weapon.def.moveMult * zoomSlow * tagFactor(a);
}

/** Applies input to velocity (snappy accel/decel so counter-strafing works) and moves the body. */
export function stepMovement(a: Actor, world: CollisionWorld, dt: number, ev: MoveEvents, frozen: boolean): void {
  const b = a.body;
  const inp = a.input;
  if (a.tagT > 0) a.tagT = Math.max(0, a.tagT - dt);
  if (a.landT > 0) a.landT = Math.max(0, a.landT - dt);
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
      const wish = Math.hypot(tx, tz);
      const speeding = tx * b.vx + tz * b.vz >= 0 && wish > Math.hypot(b.vx, b.vz);
      // Pushing against the motion brakes hardest (counter-strafe); releasing keys only coasts to a stop.
      rate = speeding ? MOVE.accel : wish > 0.01 ? MOVE.decel : MOVE.friction;
      const k = Math.min(1, (rate * dt) / dl);
      b.vx += dvx * k;
      b.vz += dvz * k;
    } else if (wx !== 0 || wz !== 0) {
      // Air control only redirects a little and never adds speed beyond the take-off speed.
      const before = Math.hypot(b.vx, b.vz);
      const k = Math.min(1, (MOVE.airAccel * dt) / dl);
      b.vx += dvx * k;
      b.vz += dvz * k;
      const after = Math.hypot(b.vx, b.vz);
      const cap = Math.max(before, 0.5);
      if (after > cap) {
        b.vx *= cap / after;
        b.vz *= cap / after;
      }
    }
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
    if (a.airTime > 0.25) {
      ev.onLand(a, fallSpeed);
      a.landT = MOVE.landPenalty;
    }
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

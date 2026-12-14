import type { WeaponDef } from '../config/weapons';
import { DEG, type Rng, type V3 } from './math';

export interface SpreadState {
  /** Current horizontal speed (m/s). */
  hSpeed: number;
  /** Full running speed for normalising movement error (m/s). */
  runSpeed: number;
  airborne: boolean;
  crouching: boolean;
  ads: boolean;
  /** Spray counter (fractional shots). */
  spray: number;
  /** Landing inaccuracy 0..1 (1 = just touched down). */
  landing?: number;
  /** Extra multiplier (e.g. alt-burst). */
  mult?: number;
}

/** Below this fraction of run speed the player counts as stopped (counter-strafe window). */
export const STOP_FRAC = 0.12;

/** Error split into its sources, in degrees (before stance multipliers). */
export interface SpreadParts {
  base: number;
  move: number;
  fire: number;
  air: number;
  mult: number;
}

/**
 * True when the next bullet is a "first shot": recovered spray, single projectile, not an
 * unscoped sniper. First shots at rest carry zero error.
 */
export function isFirstShot(def: WeaponDef, spray: number): boolean {
  return spray < 1 && def.pellets === 1 && def.category !== 'sniper' && def.category !== 'melee';
}

export function spreadParts(def: WeaponDef, s: SpreadState, out: SpreadParts): SpreadParts {
  const sp = def.spread;
  const moveFrac = Math.min(1, s.hSpeed / Math.max(0.01, s.runSpeed));
  // Below the stop threshold there is no movement error at all, so a counter-strafe restores
  // full accuracy the moment velocity is (nearly) zero. Above it error ramps toward running.
  out.move = sp.move * (moveFrac < STOP_FRAC ? 0 : moveFrac * moveFrac * 0.45 + moveFrac * 0.55);
  out.base = isFirstShot(def, s.spray) ? 0 : sp.base;
  // Spray: the first `tightShots` bullets stay tight, then error grows toward the cap.
  const tight = def.recoil.tightShots ?? 0;
  out.fire = Math.min(sp.sprayMax, Math.max(0, s.spray - 1 - tight) * sp.sprayGrowth);
  out.air = (s.airborne ? sp.jump : 0) + sp.jump * 0.5 * (s.landing ?? 0);
  let m = 1;
  if (s.crouching) m *= sp.crouchMult;
  if (s.ads) m *= sp.adsMult;
  if (s.mult !== undefined) m *= s.mult;
  out.mult = m;
  return out;
}

const partsTmp: SpreadParts = { base: 0, move: 0, fire: 0, air: 0, mult: 1 };

/** Total firing error in degrees. Uses *current* velocity, so counter-strafing works. */
export function computeSpread(def: WeaponDef, s: SpreadState): number {
  const p = spreadParts(def, s, partsTmp);
  return (p.base + p.move + p.fire + p.air) * p.mult;
}

/**
 * Perturb a unit direction randomly inside a cone of half-angle `deg` (uniform over the disc).
 * Writes into `out` and returns it.
 */
export function applySpread(dir: V3, deg: number, rng: Rng, out: V3): V3 {
  if (deg <= 0) {
    out.x = dir.x;
    out.y = dir.y;
    out.z = dir.z;
    return out;
  }
  const r = Math.tan(deg * DEG) * Math.sqrt(rng.next());
  const a = rng.next() * Math.PI * 2;
  // Build an orthonormal basis around dir.
  let ux: number, uy: number, uz: number;
  if (Math.abs(dir.y) < 0.99) {
    // u = normalize(cross(dir, up))
    ux = -dir.z;
    uy = 0;
    uz = dir.x;
  } else {
    ux = 1;
    uy = 0;
    uz = 0;
  }
  const ul = Math.hypot(ux, uy, uz);
  ux /= ul;
  uy /= ul;
  uz /= ul;
  // v = cross(u, dir)
  const vx = uy * dir.z - uz * dir.y;
  const vy = uz * dir.x - ux * dir.z;
  const vz = ux * dir.y - uy * dir.x;
  const ca = Math.cos(a) * r;
  const sa = Math.sin(a) * r;
  out.x = dir.x + ux * ca + vx * sa;
  out.y = dir.y + uy * ca + vy * sa;
  out.z = dir.z + uz * ca + vz * sa;
  const l = Math.hypot(out.x, out.y, out.z);
  out.x /= l;
  out.y /= l;
  out.z /= l;
  return out;
}

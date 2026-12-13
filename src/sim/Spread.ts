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
  /** Extra multiplier (e.g. alt-burst). */
  mult?: number;
}

/** Total firing error in degrees. Uses *current* velocity, so counter-strafing works. */
export function computeSpread(def: WeaponDef, s: SpreadState): number {
  const sp = def.spread;
  const moveFrac = Math.min(1, s.hSpeed / Math.max(0.01, s.runSpeed));
  // Below ~walk threshold error ramps in quadratically so near-stopped is near-perfect.
  const moveErr = sp.move * (moveFrac < 0.12 ? 0 : moveFrac * moveFrac * 0.45 + moveFrac * 0.55);
  const sprayErr = Math.min(sp.sprayMax, Math.max(0, s.spray - 1) * sp.sprayGrowth);
  let err = sp.base + moveErr + sprayErr + (s.airborne ? sp.jump : 0);
  if (s.crouching) err *= sp.crouchMult;
  if (s.ads) err *= sp.adsMult;
  if (s.mult !== undefined) err *= s.mult;
  return err;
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

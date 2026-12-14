import type { WeaponDef } from '../config/weapons';

export interface RecoilOffset {
  /** Degrees, positive = up. */
  pitch: number;
  /** Degrees, positive = left. */
  yaw: number;
}

/** Fraction of the normal climb applied to each bullet of the tight opening. */
export const TIGHT_CLIMB = 0.18;

/**
 * Cumulative recoil offset after `shots` shots (deterministic, learnable pattern).
 * Shot 0 has zero offset so the first bullet goes where you aim.
 * Fractional input interpolates between pattern points (used during recovery).
 */
export function recoilAt(def: WeaponDef, shots: number, out: RecoilOffset = { pitch: 0, yaw: 0 }): RecoilOffset {
  const r = def.recoil;
  const s = Math.max(0, shots);
  const tight = r.tightShots ?? 0;
  const n = r.climbShots;
  // Tight opening: bullets 2..tight+1 barely move, then the pattern climbs, then sways.
  const tightPart = Math.min(s, tight);
  const climbPart = Math.min(Math.max(0, s - tight), n);
  const tailPart = Math.max(0, s - tight - n);
  out.pitch = r.climb * (TIGHT_CLIMB * tightPart + climbPart) + r.tailClimb * tailPart;
  // Early shots drift very slightly right, then a learnable left/right sway.
  const early = -0.04 * r.climb * climbPart;
  const sway = tailPart > 0 ? r.swayAmp * Math.sin(tailPart * r.swayFreq) : 0;
  out.yaw = early + sway;
  return out;
}

/** Recover the spray counter: nothing happens until `recoveryDelay` since the last shot. */
export function recoverSpray(def: WeaponDef, spray: number, sinceLastShot: number, dt: number): number {
  if (sinceLastShot < def.recoil.recoveryDelay) return spray;
  return Math.max(0, spray - def.recoil.recoveryRate * dt);
}

import type { WeaponDef } from '../config/weapons';

export type HitZone = 'head' | 'body' | 'leg';

/** Damage for one bullet/pellet at a distance, before wall penetration. */
export function damageFor(def: WeaponDef, zone: HitZone, distance: number): number {
  let band = def.damage[0];
  for (const b of def.damage) if (distance >= b.from) band = b;
  return zone === 'head' ? band.head : zone === 'body' ? band.body : band.leg;
}

export interface Vitals {
  health: number;
  shield: number;
}

export interface DamageResult {
  healthDamage: number;
  shieldDamage: number;
  /** Total HP removed (health + shield), clamped to what the target had. */
  dealt: number;
  killed: boolean;
}

/** Shield absorbs damage first; overflow goes to health. Mutates `target`. */
export function applyDamage(target: Vitals, amount: number): DamageResult {
  const dmg = Math.max(0, Math.round(amount));
  const shieldDamage = Math.min(target.shield, dmg);
  target.shield -= shieldDamage;
  const healthDamage = Math.min(target.health, dmg - shieldDamage);
  target.health -= healthDamage;
  return { healthDamage, shieldDamage, dealt: healthDamage + shieldDamage, killed: target.health <= 0 };
}

/** Shots of a given zone needed to kill 100 HP + shield at a distance. */
export function shotsToKill(def: WeaponDef, zone: HitZone, distance: number, shield: number): number {
  const d = damageFor(def, zone, distance) * def.pellets;
  return Math.ceil((100 + shield) / d);
}

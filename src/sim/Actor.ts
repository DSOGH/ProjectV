import { MOVE } from '../config/movement';
import { WEAPONS, type Slot, type WeaponDef, type WeaponId } from '../config/weapons';
import type { Body } from './Collision';
import type { HitZone } from './Damage';
import type { TeamId } from './Economy';

export type WeaponSlot = Exclude<Slot, 'charge'>;

export interface ActorInput {
  /** -1..1 forward / right. */
  moveF: number;
  moveR: number;
  walk: boolean;
  crouch: boolean;
  jump: boolean;
  fire: boolean;
  /** ADS / alt fire (held). */
  alt: boolean;
  reload: boolean;
  slot: WeaponSlot | null;
  /** Plant / defuse (held). */
  use: boolean;
  /** Wall switches (edge). */
  interact: boolean;
  yaw: number;
  pitch: number;
}

export const emptyInput = (): ActorInput => ({
  moveF: 0, moveR: 0, walk: false, crouch: false, jump: false, fire: false, alt: false,
  reload: false, slot: null, use: false, interact: false, yaw: 0, pitch: 0,
});

export interface WeaponInstance {
  def: WeaponDef;
  ammo: number;
  reserve: number;
}

export const makeWeapon = (id: WeaponId): WeaponInstance => {
  const def = WEAPONS[id];
  return { def, ammo: def.mag, reserve: def.reserve };
};

export interface HitTally {
  damage: number;
  head: number;
  body: number;
  leg: number;
}

export const emptyTally = (): HitTally => ({ damage: 0, head: 0, body: 0, leg: 0 });

export interface MatchStats {
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  damage: number;
  headshots: number;
  plants: number;
  defuses: number;
}

export class Actor {
  readonly body: Body;
  prevX = 0;
  prevY = 0;
  prevZ = 0;
  yaw = 0;
  pitch = 0;
  crouchT = 0;
  health = 100;
  shield = 0;
  alive = true;
  hasCharge = false;
  slot: WeaponSlot = 'secondary';
  weapons: Record<WeaponSlot, WeaponInstance | null> = { primary: null, secondary: makeWeapon('pike'), melee: makeWeapon('blade') };
  // Weapon controller state
  wState: 'ready' | 'equip' | 'reload' = 'ready';
  wTimer = 0;
  wDuration = 0;
  reloadEmpty = false;
  nextFire = 0;
  burstLeft = 0;
  burstNext = 0;
  spray = 0;
  lastShot = -10;
  prevFire = false;
  prevAlt = false;
  ads = false;
  zoom = 0;
  // Movement feedback
  stepAcc = 0;
  airTime = 0;
  /** Seconds of tagging slow-down left (set when hit). */
  tagT = 0;
  /** Seconds of landing inaccuracy left. */
  landT = 0;
  // Bookkeeping
  readonly input: ActorInput = emptyInput();
  readonly stats: MatchStats = { kills: 0, deaths: 0, assists: 0, score: 0, damage: 0, headshots: 0, plants: 0, defuses: 0 };
  roundKills = 0;
  /** Per-enemy damage this round. */
  readonly dealt = new Map<number, HitTally>();
  readonly taken = new Map<number, HitTally>();
  lastDamageFrom = -1;
  lastDamageTime = -10;
  loadoutValue = 0;
  spentThisRound = 0;
  /** Credits spent per item this buy phase (for refunds). */
  readonly purchases: Array<{ item: string; cost: number }> = [];
  deathTime = -10;
  killedBy = -1;

  constructor(
    readonly id: number,
    public name: string,
    public team: TeamId,
    readonly isBot: boolean,
  ) {
    this.body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, halfW: MOVE.halfWidth, height: MOVE.standHeight, onGround: true };
  }

  get weapon(): WeaponInstance {
    return this.weapons[this.slot] ?? (this.weapons.secondary as WeaponInstance);
  }

  get height(): number {
    return MOVE.standHeight + (MOVE.crouchHeight - MOVE.standHeight) * this.crouchT;
  }

  get eyeHeight(): number {
    return MOVE.eyeStand + (MOVE.eyeCrouch - MOVE.eyeStand) * this.crouchT;
  }

  get eyeY(): number {
    return this.body.y + this.eyeHeight;
  }

  get hSpeed(): number {
    return Math.hypot(this.body.vx, this.body.vz);
  }

  bestSlot(): WeaponSlot {
    return this.weapons.primary ? 'primary' : 'secondary';
  }

  savePrev(): void {
    this.prevX = this.body.x;
    this.prevY = this.body.y;
    this.prevZ = this.body.z;
  }

  tally(map: Map<number, HitTally>, other: number): HitTally {
    let t = map.get(other);
    if (!t) {
      t = emptyTally();
      map.set(other, t);
    }
    return t;
  }

  record(map: Map<number, HitTally>, other: number, zone: HitZone, dmg: number): void {
    const t = this.tally(map, other);
    t.damage += dmg;
    t[zone] += 1;
  }

  resetRound(): void {
    this.roundKills = 0;
    this.dealt.clear();
    this.taken.clear();
    this.lastDamageFrom = -1;
    this.spentThisRound = 0;
    this.purchases.length = 0;
    this.killedBy = -1;
    this.tagT = 0;
    this.landT = 0;
  }

  resetWeaponState(): void {
    this.wState = 'ready';
    this.wTimer = 0;
    this.burstLeft = 0;
    this.spray = 0;
    this.ads = false;
    this.zoom = 0;
    this.nextFire = 0;
    this.prevFire = true;
    this.prevAlt = true;
  }

  computeLoadoutValue(shieldCost: number): number {
    let v = shieldCost;
    if (this.weapons.primary) v += this.weapons.primary.def.cost;
    if (this.weapons.secondary) v += this.weapons.secondary.def.cost;
    return v;
  }
}

/** Hitbox geometry for an actor at its current pose. */
export interface Hitboxes {
  hx: number;
  hy: number;
  hz: number;
  hr: number;
  // torso capsule
  tAy: number;
  tBy: number;
  tr: number;
  // legs capsule
  lAy: number;
  lBy: number;
  lr: number;
}

export function hitboxes(a: Actor, out: Hitboxes): Hitboxes {
  const h = a.height;
  const s = h / MOVE.standHeight;
  const y = a.body.y;
  out.hx = a.body.x;
  out.hz = a.body.z;
  // Matches view/Models.ts: helmet centre 0.16 below the top, torso from hips to collar.
  out.hr = 0.15;
  out.hy = y + h - 0.16;
  out.tAy = y + 1.0 * s;
  out.tBy = y + h - 0.5;
  out.tr = 0.24;
  out.lAy = y + 0.16;
  out.lBy = y + 0.78 * s;
  out.lr = 0.19;
  return out;
}

export const newHitboxes = (): Hitboxes => ({ hx: 0, hy: 0, hz: 0, hr: 0, tAy: 0, tBy: 0, tr: 0, lAy: 0, lBy: 0, lr: 0 });

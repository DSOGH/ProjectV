import { MELEE_HEAVY_RATE, type WeaponDef } from '../config/weapons';
import type { Actor, WeaponSlot } from './Actor';
import { recoilAt, recoverSpray } from './Recoil';
import { computeSpread } from './Spread';
import { landingFactor } from './Movement';
import { MOVE } from '../config/movement';
import { DEG } from './math';

export interface FireRequest {
  def: WeaponDef;
  yaw: number;
  pitch: number;
  spread: number;
  heavy: boolean;
}

export interface WeaponEvents {
  onEquip(a: Actor, def: WeaponDef): void;
  onReload(a: Actor, def: WeaponDef, empty: boolean): void;
  onDryFire(a: Actor): void;
  onZoom(a: Actor, level: number): void;
}

const recoilTmp = { pitch: 0, yaw: 0 };

/**
 * Where the crosshair points: view angles plus the current recoil offset. The camera renders
 * exactly this and the next bullet leaves along it, so crosshair and bullets always agree
 * (spread aside).
 */
export function aimAngles(a: Actor, yaw: number, pitch: number, out: { yaw: number; pitch: number }): { yaw: number; pitch: number } {
  recoilAt(a.weapon.def, a.spray, recoilTmp);
  out.yaw = yaw + recoilTmp.yaw * DEG;
  out.pitch = pitch + recoilTmp.pitch * DEG;
  return out;
}

export function switchSlot(a: Actor, slot: WeaponSlot, ev: WeaponEvents): boolean {
  if (slot === a.slot || !a.weapons[slot]) return false;
  a.slot = slot;
  a.wState = 'equip';
  a.wDuration = a.wTimer = a.weapon.def.equipTime;
  a.burstLeft = 0;
  a.ads = false;
  a.zoom = 0;
  a.spray = 0;
  ev.onEquip(a, a.weapon.def);
  return true;
}

export function startReload(a: Actor, infiniteAmmo: boolean, ev: WeaponEvents): boolean {
  const w = a.weapon;
  const def = w.def;
  if (def.mag === 0 || a.wState !== 'ready' || w.ammo >= def.mag) return false;
  if (w.reserve <= 0 && !infiniteAmmo) return false;
  a.reloadEmpty = w.ammo === 0;
  a.wState = 'reload';
  a.wDuration = a.wTimer = a.reloadEmpty ? def.emptyReloadTime : def.reloadTime;
  a.burstLeft = 0;
  a.ads = false;
  a.zoom = 0;
  ev.onReload(a, def, a.reloadEmpty);
  return true;
}

function fireOne(a: Actor, now: number, infiniteAmmo: boolean, spreadMult: number): FireRequest {
  const w = a.weapon;
  const def = w.def;
  if (!infiniteAmmo) w.ammo -= 1;
  const spread = computeSpread(def, {
    hSpeed: a.hSpeed,
    runSpeed: MOVE.run,
    airborne: !a.body.onGround,
    crouching: a.crouchT > 0.5,
    ads: a.ads,
    spray: a.spray,
    landing: landingFactor(a),
    mult: spreadMult,
  });
  const aim = aimAngles(a, a.yaw, a.pitch, { yaw: 0, pitch: 0 });
  a.spray += 1;
  a.lastShot = now;
  return { def, yaw: aim.yaw, pitch: aim.pitch, spread, heavy: false };
}

/**
 * Weapon controller tick: equip / reload timers, ADS & zoom, semi/auto/burst/bolt/melee
 * fire timing. Returns at most one fire request per tick.
 */
export function updateWeapon(a: Actor, dt: number, now: number, infiniteAmmo: boolean, ev: WeaponEvents): FireRequest | null {
  const inp = a.input;
  if (inp.slot) {
    switchSlot(a, inp.slot, ev);
    inp.slot = null;
  }
  if (a.wState !== 'ready') {
    a.wTimer -= dt;
    if (a.wTimer <= 0) {
      if (a.wState === 'reload') {
        const w = a.weapon;
        const need = w.def.mag - w.ammo;
        const take = infiniteAmmo ? need : Math.min(need, w.reserve);
        w.ammo += take;
        if (!infiniteAmmo) w.reserve -= take;
      }
      a.wState = 'ready';
      a.wTimer = 0;
    }
  }
  const w = a.weapon;
  const def = w.def;
  a.spray = recoverSpray(def, a.spray, now - a.lastShot, dt);

  const fireEdge = inp.fire && !a.prevFire;
  const altEdge = inp.alt && !a.prevAlt;
  a.prevFire = inp.fire;
  a.prevAlt = inp.alt;

  // ADS / zoom
  const alt = def.alt;
  if (a.wState !== 'ready') {
    a.ads = false;
  } else if (alt?.kind === 'zoom') {
    if (altEdge) {
      a.zoom = (a.zoom + 1) % ((alt.zoom?.length ?? 1) + 1);
      ev.onZoom(a, a.zoom);
    }
    a.ads = a.zoom > 0;
  } else if (alt?.kind === 'burst' && !alt.adsBurst) {
    a.ads = false;
  } else if (def.fireMode !== 'melee') {
    a.ads = inp.alt;
  }

  if (inp.reload) {
    inp.reload = false;
    startReload(a, infiniteAmmo, ev);
  }
  if (a.wState !== 'ready') return null;

  if (def.fireMode === 'melee') {
    if (now < a.nextFire) return null;
    if (inp.fire) {
      a.nextFire = now + 1 / def.rate;
      a.lastShot = now;
      return { def, yaw: a.yaw, pitch: a.pitch, spread: 0, heavy: false };
    }
    if (inp.alt) {
      a.nextFire = now + 1 / MELEE_HEAVY_RATE;
      a.lastShot = now;
      return { def, yaw: a.yaw, pitch: a.pitch, spread: 0, heavy: true };
    }
    return null;
  }

  // Burst in progress
  if (a.burstLeft > 0) {
    if (now >= a.burstNext && w.ammo > 0) {
      a.burstLeft -= 1;
      a.burstNext = now + 1 / (alt?.burstRate ?? def.rate);
      if (a.burstLeft === 0 || w.ammo <= 1) {
        a.burstLeft = 0;
        a.nextFire = now + (1 / def.rate) * 2.2;
      }
      return fireOne(a, now, infiniteAmmo, alt?.spreadMult ?? 1);
    }
    if (w.ammo <= 0) a.burstLeft = 0;
    return null;
  }

  const wantsBurst =
    alt?.kind === 'burst' && ((alt.adsBurst && a.ads && fireEdge) || (!alt.adsBurst && altEdge));
  const wantsShot = def.fireMode === 'auto' ? inp.fire : fireEdge;
  if (!wantsBurst && !wantsShot) return null;
  if (now < a.nextFire) return null;
  if (w.ammo <= 0) {
    if (!startReload(a, infiniteAmmo, ev) && (fireEdge || altEdge)) ev.onDryFire(a);
    return null;
  }
  if (wantsBurst) {
    a.burstLeft = (alt?.burst ?? 3) - 1;
    a.burstNext = now + 1 / (alt?.burstRate ?? def.rate);
    if (a.burstLeft === 0) a.nextFire = now + (1 / def.rate) * 2.2;
    return fireOne(a, now, infiniteAmmo, alt?.spreadMult ?? 1);
  }
  const interval = 1 / def.rate;
  a.nextFire = now - a.nextFire < interval ? a.nextFire + interval : now + interval;
  if (a.nextFire < now) a.nextFire = now + interval;
  return fireOne(a, now, infiniteAmmo, 1);
}

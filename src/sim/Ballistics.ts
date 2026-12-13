import { PENETRATION } from '../config/weapons';
import type { MatTag } from '../config/maps/types';
import { hitboxes, newHitboxes, type Actor } from './Actor';
import type { CollisionWorld, Solid } from './Collision';
import type { HitZone } from './Damage';

export interface Impact {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  mat: MatTag;
}

export interface TraceResult {
  endX: number;
  endY: number;
  endZ: number;
  impacts: Impact[];
  hit: { actor: Actor; zone: HitZone; t: number; x: number; y: number; z: number } | null;
  /** Damage multiplier after wall penetration. */
  mult: number;
  wallbang: boolean;
}

const hb = newHitboxes();
const pierced: Array<[Solid, number, number]> = [];

/** Ray vs sphere; returns entry distance or -1. */
export function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const h = b * b - c;
  if (h < 0) return -1;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : -1;
}

/** Ray vs vertical capsule from (x, ay, z) to (x, by, z); returns entry distance or -1. */
export function rayCapsule(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, ay: number, by: number, z: number, r: number): number {
  const bay = by - ay;
  const oax = ox - x;
  const oay = oy - ay;
  const oaz = oz - z;
  const baba = bay * bay;
  const bard = bay * dy;
  const baoa = bay * oay;
  const rdoa = dx * oax + dy * oay + dz * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const a = baba - bard * bard;
  if (Math.abs(a) < 1e-9) {
    const t1 = raySphere(ox, oy, oz, dx, dy, dz, x, ay, z, r);
    const t2 = raySphere(ox, oy, oz, dx, dy, dz, x, by, z, r);
    if (t1 < 0) return t2;
    if (t2 < 0) return t1;
    return Math.min(t1, t2);
  }
  const b = baba * rdoa - baoa * bard;
  const c = baba * oaoa - baoa * baoa - r * r * baba;
  const h = b * b - a * c;
  if (h < 0) return -1;
  const t = (-b - Math.sqrt(h)) / a;
  const y = baoa + t * bard;
  if (y > 0 && y < baba) return t >= 0 ? t : -1;
  const cy = y <= 0 ? ay : by;
  return raySphere(ox, oy, oz, dx, dy, dz, x, cy, z, r);
}

/** Nearest hitbox intersection on an actor. */
export function rayActor(a: Actor, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): { t: number; zone: HitZone } | null {
  hitboxes(a, hb);
  // Cheap reject: bounding cylinder.
  const cx = hb.hx - ox;
  const cz = hb.hz - oz;
  const along = cx * dx + cz * dz;
  const perp2 = cx * cx + cz * cz - (along * along) / Math.max(1e-9, dx * dx + dz * dz);
  if (perp2 > 0.7 * 0.7 && Math.abs(dx) + Math.abs(dz) > 1e-3) return null;
  let best = Infinity;
  let zone: HitZone = 'body';
  const th = raySphere(ox, oy, oz, dx, dy, dz, hb.hx, hb.hy, hb.hz, hb.hr);
  if (th >= 0 && th < best) {
    best = th;
    zone = 'head';
  }
  const tt = rayCapsule(ox, oy, oz, dx, dy, dz, hb.hx, hb.tAy, hb.tBy, hb.hz, hb.tr);
  if (tt >= 0 && tt < best - 0.02) {
    best = tt;
    zone = 'body';
  }
  const tl = rayCapsule(ox, oy, oz, dx, dy, dz, hb.hx, hb.lAy, hb.lBy, hb.hz, hb.lr);
  if (tl >= 0 && tl < best - 0.02) {
    best = tl;
    zone = 'leg';
  }
  return best < Infinity ? { t: best, zone } : null;
}

/**
 * Hitscan through the world with wall penetration. Teammates are ignored (no friendly fire).
 */
export function traceShot(
  world: CollisionWorld,
  actors: readonly Actor[],
  shooter: Actor,
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  range: number,
  penTier: 0 | 1 | 2,
  out: TraceResult,
): TraceResult {
  out.impacts.length = 0;
  out.hit = null;
  out.mult = 1;
  out.wallbang = false;
  let hitT = range;
  let hitActor: Actor | null = null;
  let hitZone: HitZone = 'body';
  for (const a of actors) {
    if (!a.alive || a === shooter || a.team === shooter.team) continue;
    const r = rayActor(a, ox, oy, oz, dx, dy, dz);
    if (r && r.t < hitT) {
      hitT = r.t;
      hitActor = a;
      hitZone = r.zone;
    }
  }
  world.raycastAll(ox, oy, oz, dx, dy, dz, hitT, pierced);
  const pen = PENETRATION[penTier];
  let stopT = hitT;
  let stopped = false;
  for (const [s, tIn, tOut] of pierced) {
    if (tIn >= stopT) break;
    // Entry decal.
    const ix = ox + dx * tIn;
    const iy = oy + dy * tIn;
    const iz = oz + dz * tIn;
    const n = faceNormal(s, ix, iy, iz);
    if (out.impacts.length < 6) out.impacts.push({ x: ix, y: iy, z: iz, nx: n[0], ny: n[1], nz: n[2], mat: s.mat });
    const thick = tOut - tIn;
    if (s.pen && thick <= pen.maxThickness) {
      out.mult *= pen.keep;
      out.wallbang = true;
      continue;
    }
    stopT = tIn;
    stopped = true;
    break;
  }
  if (!stopped && hitActor) {
    out.hit = { actor: hitActor, zone: hitZone, t: hitT, x: ox + dx * hitT, y: oy + dy * hitT, z: oz + dz * hitT };
  }
  const endT = stopped ? stopT : hitActor ? hitT : range;
  out.endX = ox + dx * endT;
  out.endY = oy + dy * endT;
  out.endZ = oz + dz * endT;
  return out;
}

function faceNormal(s: Solid, x: number, y: number, z: number): [number, number, number] {
  const d = [Math.abs(x - s.minX), Math.abs(x - s.maxX), Math.abs(y - s.minY), Math.abs(y - s.maxY), Math.abs(z - s.minZ), Math.abs(z - s.maxZ)];
  let k = 0;
  for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i;
  return [k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, k === 4 ? -1 : k === 5 ? 1 : 0];
}

export const newTrace = (): TraceResult => ({ endX: 0, endY: 0, endZ: 0, impacts: [], hit: null, mult: 1, wallbang: false });

/** Line of sight between two points against geometry (closed doors and barriers block). */
export function lineOfSight(world: CollisionWorld, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-6) return true;
  return !world.raycast(ax, ay, az, dx / d, dy / d, dz / d, d, losHit);
}
const losHit = { t: 0, nx: 0, ny: 0, nz: 0, solid: null as Solid | null };

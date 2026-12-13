import type { MatTag } from '../config/maps/types';

export type SolidKind = 'static' | 'door' | 'barrier';

export interface Solid {
  id: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  mat: MatTag;
  pen: boolean;
  kind: SolidKind;
  /** Door id or barrier side ('atk' | 'def'). */
  tag: string;
  enabled: boolean;
  /** Rendered but not collidable. */
  ghost: boolean;
}

export interface RayHit {
  t: number;
  nx: number;
  ny: number;
  nz: number;
  solid: Solid | null;
}

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  halfW: number;
  height: number;
  onGround: boolean;
}

interface BvhNode {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  left: number;
  right: number;
  start: number;
  count: number;
}

const EPS = 1e-4;

/** Static AABB world with a BVH plus a short list of dynamic solids (doors, spawn barriers). */
export class CollisionWorld {
  readonly statics: Solid[] = [];
  readonly dynamics: Solid[] = [];
  private nodes: BvhNode[] = [];
  private order: Solid[] = [];
  private readonly tmp: Solid[] = [];
  private readonly pre: Solid[] = [];

  addSolid(s: Solid): void {
    if (s.ghost) return;
    if (s.kind === 'static') this.statics.push(s);
    else this.dynamics.push(s);
  }

  build(): void {
    this.order = this.statics.slice();
    this.nodes = [];
    if (this.order.length) this.buildNode(0, this.order.length);
  }

  private buildNode(start: number, end: number): number {
    const idx = this.nodes.length;
    const n: BvhNode = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity, left: -1, right: -1, start, count: end - start };
    this.nodes.push(n);
    for (let i = start; i < end; i++) {
      const s = this.order[i];
      if (s.minX < n.minX) n.minX = s.minX;
      if (s.minY < n.minY) n.minY = s.minY;
      if (s.minZ < n.minZ) n.minZ = s.minZ;
      if (s.maxX > n.maxX) n.maxX = s.maxX;
      if (s.maxY > n.maxY) n.maxY = s.maxY;
      if (s.maxZ > n.maxZ) n.maxZ = s.maxZ;
    }
    if (end - start <= 4) return idx;
    const ex = n.maxX - n.minX;
    const ey = n.maxY - n.minY;
    const ez = n.maxZ - n.minZ;
    const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
    const c = (s: Solid) => (axis === 0 ? s.minX + s.maxX : axis === 1 ? s.minY + s.maxY : s.minZ + s.maxZ);
    const slice = this.order.slice(start, end).sort((a, b) => c(a) - c(b));
    for (let i = 0; i < slice.length; i++) this.order[start + i] = slice[i];
    const mid = (start + end) >> 1;
    n.count = 0;
    n.left = this.buildNode(start, mid);
    n.right = this.buildNode(mid, end);
    return idx;
  }

  /** Collect solids overlapping the AABB (statics + enabled dynamics). */
  query(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, out: Solid[], includeDynamic = true): Solid[] {
    out.length = 0;
    if (this.nodes.length) {
      const stack = [0];
      while (stack.length) {
        const n = this.nodes[stack.pop() as number];
        if (n.maxX <= minX || n.minX >= maxX || n.maxY <= minY || n.minY >= maxY || n.maxZ <= minZ || n.minZ >= maxZ) continue;
        if (n.left < 0) {
          for (let i = n.start; i < n.start + n.count; i++) {
            const s = this.order[i];
            if (s.maxX > minX && s.minX < maxX && s.maxY > minY && s.minY < maxY && s.maxZ > minZ && s.minZ < maxZ) out.push(s);
          }
        } else {
          stack.push(n.left, n.right);
        }
      }
    }
    if (includeDynamic) {
      for (const s of this.dynamics) {
        if (!s.enabled) continue;
        if (s.maxX > minX && s.minX < maxX && s.maxY > minY && s.minY < maxY && s.maxZ > minZ && s.minZ < maxZ) out.push(s);
      }
    }
    return out;
  }

  isFree(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, includeDynamic = true): boolean {
    return this.query(minX, minY, minZ, maxX, maxY, maxZ, this.tmp, includeDynamic).length === 0;
  }

  /** Highest solid top within [yLo, yHi] under a square footprint, or -Infinity. */
  floorBelow(x: number, z: number, halfW: number, yLo: number, yHi: number, includeDynamic = true): number {
    const list = this.query(x - halfW, yLo - 0.01, z - halfW, x + halfW, yHi, z + halfW, this.tmp, includeDynamic);
    let best = -Infinity;
    for (const s of list) if (s.maxY <= yHi + EPS && s.maxY > best) best = s.maxY;
    return best;
  }

  /** Nearest ray hit against statics and enabled dynamics. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, hit: RayHit, includeDynamic = true): boolean {
    hit.t = maxT;
    hit.solid = null;
    const ix = 1 / (dx || 1e-12);
    const iy = 1 / (dy || 1e-12);
    const iz = 1 / (dz || 1e-12);
    if (this.nodes.length) {
      const stack = [0];
      while (stack.length) {
        const n = this.nodes[stack.pop() as number];
        if (slab(ox, oy, oz, ix, iy, iz, n.minX, n.minY, n.minZ, n.maxX, n.maxY, n.maxZ, hit.t) === Infinity) continue;
        if (n.left < 0) {
          for (let i = n.start; i < n.start + n.count; i++) this.testSolid(this.order[i], ox, oy, oz, ix, iy, iz, hit);
        } else stack.push(n.left, n.right);
      }
    }
    if (includeDynamic) for (const s of this.dynamics) if (s.enabled) this.testSolid(s, ox, oy, oz, ix, iy, iz, hit);
    return hit.solid !== null;
  }

  private testSolid(s: Solid, ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, hit: RayHit): void {
    const t = slab(ox, oy, oz, ix, iy, iz, s.minX, s.minY, s.minZ, s.maxX, s.maxY, s.maxZ, hit.t);
    if (t < hit.t) {
      hit.t = t;
      hit.solid = s;
      slabNormal(ox, oy, oz, ix, iy, iz, s, t, hit);
    }
  }

  /**
   * All solids pierced by the ray up to maxT, sorted by entry distance.
   * Each entry: [solid, tEnter, tExit].
   */
  raycastAll(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, out: Array<[Solid, number, number]>): Array<[Solid, number, number]> {
    out.length = 0;
    const ix = 1 / (dx || 1e-12);
    const iy = 1 / (dy || 1e-12);
    const iz = 1 / (dz || 1e-12);
    const visit = (s: Solid) => {
      const r = slabRange(ox, oy, oz, ix, iy, iz, s);
      if (r && r[0] < maxT) out.push([s, r[0], r[1]]);
    };
    if (this.nodes.length) {
      const stack = [0];
      while (stack.length) {
        const n = this.nodes[stack.pop() as number];
        if (slab(ox, oy, oz, ix, iy, iz, n.minX, n.minY, n.minZ, n.maxX, n.maxY, n.maxZ, maxT) === Infinity) continue;
        if (n.left < 0) for (let i = n.start; i < n.start + n.count; i++) visit(this.order[i]);
        else stack.push(n.left, n.right);
      }
    }
    for (const s of this.dynamics) if (s.enabled) visit(s);
    out.sort((a, b) => a[1] - b[1]);
    return out;
  }

  /**
   * Axis-separated move-and-slide for an upright box body with step-up and ground snapping.
   */
  moveBody(b: Body, dt: number, stepHeight: number): void {
    const maxD = Math.max(Math.abs(b.vx), Math.abs(b.vy), Math.abs(b.vz)) * dt;
    const steps = Math.max(1, Math.ceil(maxD / 0.2));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const wasGround = b.onGround;
      b.onGround = false;
      this.moveAxis(b, 1, b.vy * h);
      const grounded = wasGround || b.onGround;
      this.moveHorizontal(b, 0, b.vx * h, grounded, stepHeight);
      this.moveHorizontal(b, 2, b.vz * h, grounded, stepHeight);
      if (!b.onGround && wasGround && b.vy <= 0) {
        // Snap down small drops (stairs going down).
        const top = this.floorBelow(b.x, b.z, b.halfW, b.y - stepHeight - 0.05, b.y + EPS);
        if (top > -Infinity && b.y - top <= stepHeight + 0.05) {
          b.y = top;
          b.vy = 0;
          b.onGround = true;
        }
      }
      if (!b.onGround) {
        // Resting contact check (standing still on a surface).
        if (b.vy <= 0 && !this.isFree(b.x - b.halfW + EPS, b.y - 0.02, b.z - b.halfW + EPS, b.x + b.halfW - EPS, b.y, b.z + b.halfW - EPS)) b.onGround = true;
      }
    }
  }

  private collectPre(b: Body): void {
    this.query(b.x - b.halfW, b.y, b.z - b.halfW, b.x + b.halfW, b.y + b.height, b.z + b.halfW, this.pre);
  }

  /** Returns true if blocked. */
  private moveAxis(b: Body, axis: 0 | 1 | 2, delta: number): boolean {
    if (delta === 0) return false;
    this.collectPre(b);
    let x = b.x;
    let y = b.y;
    let z = b.z;
    if (axis === 0) x += delta;
    else if (axis === 1) y += delta;
    else z += delta;
    const hits = this.query(x - b.halfW, y, z - b.halfW, x + b.halfW, y + b.height, z + b.halfW, this.tmp);
    let blocked = false;
    for (const s of hits) {
      if (this.pre.includes(s)) continue;
      blocked = true;
      if (axis === 0) x = delta > 0 ? Math.min(x, s.minX - b.halfW - EPS) : Math.max(x, s.maxX + b.halfW + EPS);
      else if (axis === 1) y = delta > 0 ? Math.min(y, s.minY - b.height - EPS) : Math.max(y, s.maxY + EPS);
      else z = delta > 0 ? Math.min(z, s.minZ - b.halfW - EPS) : Math.max(z, s.maxZ + b.halfW + EPS);
    }
    if (blocked) {
      if (axis === 0) {
        b.vx = 0;
      } else if (axis === 1) {
        if (delta < 0) b.onGround = true;
        b.vy = 0;
      } else b.vz = 0;
    }
    b.x = x;
    b.y = y;
    b.z = z;
    return blocked;
  }

  private moveHorizontal(b: Body, axis: 0 | 2, delta: number, grounded: boolean, stepHeight: number): void {
    if (delta === 0) return;
    const ox = b.x;
    const oy = b.y;
    const oz = b.z;
    const ovx = b.vx;
    const ovz = b.vz;
    const blocked = this.moveAxis(b, axis, delta);
    if (!blocked || !grounded || stepHeight <= 0) return;
    // Try stepping up.
    const tx = axis === 0 ? ox + delta : ox;
    const tz = axis === 2 ? oz + delta : oz;
    const ty = oy + stepHeight;
    if (!this.isFree(ox - b.halfW, oy + b.height, oz - b.halfW, ox + b.halfW, ty + b.height, oz + b.halfW)) return;
    if (!this.isFree(tx - b.halfW, ty, tz - b.halfW, tx + b.halfW, ty + b.height, tz + b.halfW)) return;
    const top = this.floorBelow(tx, tz, b.halfW - EPS, oy - EPS, ty);
    if (top === -Infinity || top <= oy + EPS) return;
    b.x = tx;
    b.z = tz;
    b.y = top + EPS;
    b.vx = ovx;
    b.vz = ovz;
    b.vy = 0;
    b.onGround = true;
  }
}

function slab(ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, maxT: number): number {
  let t1 = (minX - ox) * ix;
  let t2 = (maxX - ox) * ix;
  let tmin = Math.min(t1, t2);
  let tmax = Math.max(t1, t2);
  t1 = (minY - oy) * iy;
  t2 = (maxY - oy) * iy;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  t1 = (minZ - oz) * iz;
  t2 = (maxZ - oz) * iz;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  if (tmax < Math.max(tmin, 0) || tmin > maxT) return Infinity;
  return Math.max(tmin, 0);
}

function slabRange(ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, s: Solid): [number, number] | null {
  let t1 = (s.minX - ox) * ix;
  let t2 = (s.maxX - ox) * ix;
  let tmin = Math.min(t1, t2);
  let tmax = Math.max(t1, t2);
  t1 = (s.minY - oy) * iy;
  t2 = (s.maxY - oy) * iy;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  t1 = (s.minZ - oz) * iz;
  t2 = (s.maxZ - oz) * iz;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  if (tmax < Math.max(tmin, 0)) return null;
  return [Math.max(tmin, 0), tmax];
}

function slabNormal(ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, s: Solid, t: number, hit: RayHit): void {
  const px = ox + t / ix;
  const py = oy + t / iy;
  const pz = oz + t / iz;
  const d = [Math.abs(px - s.minX), Math.abs(px - s.maxX), Math.abs(py - s.minY), Math.abs(py - s.maxY), Math.abs(pz - s.minZ), Math.abs(pz - s.maxZ)];
  let k = 0;
  for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i;
  hit.nx = k === 0 ? -1 : k === 1 ? 1 : 0;
  hit.ny = k === 2 ? -1 : k === 3 ? 1 : 0;
  hit.nz = k === 4 ? -1 : k === 5 ? 1 : 0;
}

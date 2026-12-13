import type { CompiledMap } from '../sim/MapCompile';
import type { CollisionWorld, Solid } from '../sim/Collision';
import type { V3 } from '../sim/math';

export interface NavNode {
  id: number;
  x: number;
  y: number;
  z: number;
  /** Neighbour ids and costs. */
  edges: number[];
  costs: number[];
  /** Door id per edge ('' if none). */
  doors: string[];
}

const AGENT_HALF = 0.36;
const AGENT_H = 1.8;
const MAX_STEP = 0.7;
const MAX_DROP = 3.2;
const MAX_FLOOR = 4.5;

/**
 * Navigation graph generated from map geometry on a 1 m lattice (multi-level aware:
 * walkways and stairs produce stacked nodes). Edges are validated with AABB clearance
 * sweeps against static geometry; edges through site doors are tagged so A* can avoid
 * them while the door is shut.
 */
export class NavGraph {
  readonly nodes: NavNode[] = [];
  private readonly columns = new Map<number, number[]>();
  private readonly spacing = 1;
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly tmp: Solid[] = [];

  constructor(readonly map: CompiledMap) {
    const b = map.bounds;
    this.x0 = b.x0 + 0.5;
    this.z0 = b.z0 + 0.5;
    this.nx = Math.floor(b.x1 - b.x0);
    this.nz = Math.floor(b.z1 - b.z0);
    this.generate();
  }

  private key(ix: number, iz: number): number {
    return iz * 4096 + ix;
  }

  private generate(): void {
    const w = this.map.world;
    for (let iz = 0; iz < this.nz; iz++) {
      for (let ix = 0; ix < this.nx; ix++) {
        const x = this.x0 + ix * this.spacing;
        const z = this.z0 + iz * this.spacing;
        const tops = new Set<number>();
        w.query(x - 0.01, -2, z - 0.01, x + 0.01, MAX_FLOOR, z + 0.01, this.tmp, false);
        for (const s of this.tmp) if (s.maxY <= MAX_FLOOR) tops.add(Math.round(s.maxY * 1000) / 1000);
        const ids: number[] = [];
        for (const y of [...tops].sort((a, b) => a - b)) {
          if (!w.isFree(x - AGENT_HALF, y + 0.45, z - AGENT_HALF, x + AGENT_HALF, y + AGENT_H, z + AGENT_HALF, false)) continue;
          if (!w.isFree(x - 0.02, y + 0.05, z - 0.02, x + 0.02, y + AGENT_H, z + 0.02, false)) continue;
          const node: NavNode = { id: this.nodes.length, x, y, z, edges: [], costs: [], doors: [] };
          this.nodes.push(node);
          ids.push(node.id);
        }
        if (ids.length) this.columns.set(this.key(ix, iz), ids);
      }
    }
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
    for (const n of this.nodes) {
      const ix = Math.round((n.x - this.x0) / this.spacing);
      const iz = Math.round((n.z - this.z0) / this.spacing);
      for (const [dx, dz] of dirs) {
        const col = this.columns.get(this.key(ix + dx, iz + dz));
        if (!col) continue;
        for (const mid of col) {
          const m = this.nodes[mid];
          const dh = m.y - n.y;
          if (dh > MAX_STEP || dh < -MAX_DROP) continue;
          if (!this.edgeClear(w, n, m)) continue;
          const dist = Math.hypot(m.x - n.x, dh, m.z - n.z);
          n.edges.push(m.id);
          n.costs.push(dist + (dh < -MAX_STEP ? 1.5 : 0));
          n.doors.push(this.doorOn(n, m));
        }
      }
    }
  }

  private edgeClear(w: CollisionWorld, a: NavNode, b: NavNode): boolean {
    const top = Math.max(a.y, b.y);
    const lo = Math.min(a.y, b.y);
    const minX = Math.min(a.x, b.x) - AGENT_HALF;
    const maxX = Math.max(a.x, b.x) + AGENT_HALF;
    const minZ = Math.min(a.z, b.z) - AGENT_HALF;
    const maxZ = Math.max(a.z, b.z) + AGENT_HALF;
    if (top - lo <= MAX_STEP) {
      // Walk / step: clear above the higher floor, and supported at the midpoint.
      if (!w.isFree(minX, top + 0.45, minZ, maxX, top + AGENT_H, maxZ, false)) return false;
      const f = w.floorBelow((a.x + b.x) / 2, (a.z + b.z) / 2, 0.2, lo - 0.3, top + 0.05, false);
      return f >= lo - 0.3;
    }
    // Drop: the space at the upper height above both columns must be clear, and the lower
    // column must be open all the way down (no deck in between).
    const low = a.y < b.y ? a : b;
    if (!w.isFree(minX, top + 0.05, minZ, maxX, top + AGENT_H, maxZ, false)) return false;
    return w.isFree(low.x - AGENT_HALF, lo + 0.45, low.z - AGENT_HALF, low.x + AGENT_HALF, top + AGENT_H, low.z + AGENT_HALF, false);
  }

  private doorOn(a: NavNode, b: NavNode): string {
    for (const d of this.map.doors) {
      const minX = Math.min(a.x, b.x) - 0.1;
      const maxX = Math.max(a.x, b.x) + 0.1;
      const minZ = Math.min(a.z, b.z) - 0.1;
      const maxZ = Math.max(a.z, b.z) + 0.1;
      if (d.maxX > minX && d.minX < maxX && d.maxZ > minZ && d.minZ < maxZ && d.minY < Math.max(a.y, b.y) + 1) return d.tag;
    }
    return '';
  }

  /** Closest node to a world point (prefers the floor at or just below the point). */
  nearest(p: V3): NavNode | null {
    const ix = Math.round((p.x - this.x0) / this.spacing);
    const iz = Math.round((p.z - this.z0) / this.spacing);
    let best: NavNode | null = null;
    let bestD = Infinity;
    for (let r = 0; r <= 3; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const col = this.columns.get(this.key(ix + dx, iz + dz));
          if (!col) continue;
          for (const id of col) {
            const n = this.nodes[id];
            const dy = n.y - p.y;
            const d = Math.hypot(n.x - p.x, n.z - p.z) + (dy > 0.6 ? dy * 4 : Math.abs(dy) * 1.5);
            if (n.edges.length && d < bestD) {
              bestD = d;
              best = n;
            }
          }
        }
      }
      if (best && (r - 0.5) * this.spacing > bestD) return best;
    }
    return best;
  }

  /** A* path from a to b. `closedDoors` edges are impassable. Returns node list or null. */
  findPath(from: V3, to: V3, closedDoors: ReadonlySet<string> = EMPTY, avoid?: (n: NavNode) => number): NavNode[] | null {
    const s = this.nearest(from);
    const g = this.nearest(to);
    if (!s || !g) return null;
    if (s === g) return [g];
    const N = this.nodes.length;
    const gScore = new Float64Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    gScore[s.id] = 0;
    heap.push(s.id, this.h(s, g));
    while (heap.size) {
      const cur = heap.pop();
      if (cur === g.id) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const n = this.nodes[cur];
      for (let i = 0; i < n.edges.length; i++) {
        const e = n.edges[i];
        if (closed[e]) continue;
        if (n.doors[i] && closedDoors.has(n.doors[i])) continue;
        const m = this.nodes[e];
        const cost = gScore[cur] + n.costs[i] + (avoid ? avoid(m) : 0);
        if (cost < gScore[e]) {
          gScore[e] = cost;
          came[e] = cur;
          heap.push(e, cost + this.h(m, g));
        }
      }
    }
    if (came[g.id] < 0) return null;
    const path: NavNode[] = [];
    for (let c = g.id; c !== -1; c = came[c]) path.push(this.nodes[c]);
    path.reverse();
    return path;
  }

  private h(a: NavNode, b: NavNode): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  /** Reachable node ids from a start (BFS), ignoring doors. */
  reachable(from: V3): Set<number> {
    const s = this.nearest(from);
    const seen = new Set<number>();
    if (!s) return seen;
    const q = [s.id];
    seen.add(s.id);
    while (q.length) {
      const n = this.nodes[q.pop() as number];
      for (const e of n.edges) if (!seen.has(e)) {
        seen.add(e);
        q.push(e);
      }
    }
    return seen;
  }
}

const EMPTY: ReadonlySet<string> = new Set();

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    const ids = this.ids;
    const keys = this.keys;
    let i = ids.length;
    ids.push(id);
    keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      ids[i] = ids[p];
      keys[i] = keys[p];
      i = p;
    }
    ids[i] = id;
    keys[i] = key;
  }
  pop(): number {
    const ids = this.ids;
    const keys = this.keys;
    const top = ids[0];
    const lastId = ids.pop() as number;
    const lastKey = keys.pop() as number;
    if (ids.length) {
      let i = 0;
      const n = ids.length;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        let mk = lastKey;
        if (l < n && keys[l] < mk) {
          m = l;
          mk = keys[l];
        }
        if (r < n && keys[r] < mk) m = r;
        if (m === i) break;
        ids[i] = ids[m];
        keys[i] = keys[m];
        i = m;
      }
      ids[i] = lastId;
      keys[i] = lastKey;
    }
    return top;
  }
}

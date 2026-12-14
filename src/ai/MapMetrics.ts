import type { MapDef, P3 } from '../config/maps/types';
import type { NavGraph } from './NavGraph';
import { MOVE } from '../config/movement';

export interface MapMetrics {
  /** Seconds of running (nav path length / run speed). */
  atkToSite: Record<string, number>;
  defToSite: Record<string, number>;
  midToSite: Record<string, number>;
  rotate: number;
  siteSize: Record<string, number>;
}

const v = (p: P3) => ({ x: p[0], y: p[1], z: p[2] });

export function pathLength(nav: NavGraph, a: P3, b: P3): number {
  const path = nav.findPath(v(a), v(b));
  if (!path) return Infinity;
  let d = Math.hypot(path[0].x - a[0], path[0].z - a[2]);
  for (let i = 1; i < path.length; i++) d += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z);
  return d;
}

/** Timings measured through the nav graph at run speed. `mid` is the mid-courtyard centre. */
export function measureMap(def: MapDef, nav: NavGraph, mid: P3): MapMetrics {
  const t = (a: P3, b: P3) => pathLength(nav, a, b) / MOVE.run;
  const m: MapMetrics = { atkToSite: {}, defToSite: {}, midToSite: {}, rotate: 0, siteSize: {} };
  for (const s of def.sites) {
    const c: P3 = [(s.min[0] + s.max[0]) / 2, 0, (s.min[2] + s.max[2]) / 2];
    m.atkToSite[s.id] = t(def.spawns.atk.center, s.plant[0]);
    m.defToSite[s.id] = t(def.spawns.def.center, s.plant[0]);
    m.midToSite[s.id] = t(mid, s.plant[0]);
    m.siteSize[s.id] = Math.max(s.max[0] - s.min[0], s.max[2] - s.min[2]);
    void c;
  }
  if (def.sites.length >= 2) m.rotate = t(def.sites[0].plant[0], def.sites[1].plant[0]);
  return m;
}

/**
 * Longest horizontal sightlines at eye height from reachable walkable spots (ray casts in 16 directions
 * from every other nav node). Returns the sorted top distances.
 */
export function longestSightlines(nav: NavGraph, from: P3, top = 5): number[] {
  const w = nav.map.world;
  const reach = nav.reachable(v(from));
  const hit = { t: 0, nx: 0, ny: 0, nz: 0, solid: null };
  const best: number[] = [];
  for (let i = 0; i < nav.nodes.length; i += 2) {
    const n = nav.nodes[i];
    if (!reach.has(n.id)) continue;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      w.raycast(n.x, n.y + 1.6, n.z, dx, 0, dz, 200, hit);
      best.push(hit.t);
    }
  }
  return best.sort((a, b) => b - a).slice(0, top);
}

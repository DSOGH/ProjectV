import { GRID_LEGEND, type BoxDef, type MapDef, type MatTag, type Rect, type StairsDef } from '../config/maps/types';
import { CollisionWorld, type Solid } from './Collision';

export interface CompiledMap {
  def: MapDef;
  solids: Solid[];
  world: CollisionWorld;
  bounds: Rect;
  doors: Solid[];
  barriers: Solid[];
  /** Collision for instanced props (rendered separately). */
  props: Solid[];
}

let nextId = 1;

function solid(min: readonly number[], max: readonly number[], mat: MatTag, pen: boolean, kind: Solid['kind'] = 'static', tag = '', ghost = false): Solid {
  return {
    id: nextId++,
    minX: Math.min(min[0], max[0]),
    minY: Math.min(min[1], max[1]),
    minZ: Math.min(min[2], max[2]),
    maxX: Math.max(min[0], max[0]),
    maxY: Math.max(min[1], max[1]),
    maxZ: Math.max(min[2], max[2]),
    mat,
    pen,
    kind,
    tag,
    enabled: true,
    ghost,
  };
}

/** Greedy rectangle merge of equal grid chars into boxes. */
function gridBoxes(def: MapDef): Solid[] {
  const rows = def.grid;
  const H = rows.length;
  const W = rows[0].length;
  const used: boolean[][] = rows.map((r) => Array.from(r, () => false));
  const out: Solid[] = [];
  const cs = def.cell;
  const ox = -(W * cs) / 2;
  const oz = -(H * cs) / 2;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const ch = rows[r][c];
      const leg = GRID_LEGEND[ch];
      if (!leg || used[r][c]) continue;
      let w = 1;
      while (c + w < W && rows[r][c + w] === ch && !used[r][c + w]) w++;
      let h = 1;
      outer: while (r + h < H) {
        for (let k = 0; k < w; k++) if (rows[r + h][c + k] !== ch || used[r + h][c + k]) break outer;
        h++;
      }
      for (let rr = r; rr < r + h; rr++) for (let cc = c; cc < c + w; cc++) used[rr][cc] = true;
      out.push(solid([ox + c * cs, 0, oz + r * cs], [ox + (c + w) * cs, leg.h, oz + (r + h) * cs], leg.mat, leg.pen));
    }
  }
  return out;
}

/** Stairs become stacked step boxes, each running from its start edge to the top end. */
export function stairsBoxes(s: StairsDef): Solid[] {
  const out: Solid[] = [];
  const rise = (s.y1 - s.y0) / s.steps;
  for (let i = 0; i < s.steps; i++) {
    const top = s.y0 + rise * (i + 1);
    const f = i / s.steps;
    let x0 = s.x0;
    let x1 = s.x1;
    let z0 = s.z0;
    let z1 = s.z1;
    if (s.dir === '-z') z1 = s.z1 - (s.z1 - s.z0) * f;
    else if (s.dir === '+z') z0 = s.z0 + (s.z1 - s.z0) * f;
    else if (s.dir === '-x') x1 = s.x1 - (s.x1 - s.x0) * f;
    else x0 = s.x0 + (s.x1 - s.x0) * f;
    // Only the strip of this step (keeps triangle count low); lower parts are covered by earlier steps.
    if (s.dir === '-z') z0 = Math.max(s.z0, z1 - (s.z1 - s.z0) / s.steps);
    else if (s.dir === '+z') z1 = Math.min(s.z1, z0 + (s.z1 - s.z0) / s.steps);
    else if (s.dir === '-x') x0 = Math.max(s.x0, x1 - (s.x1 - s.x0) / s.steps);
    else x1 = Math.min(s.x1, x0 + (s.x1 - s.x0) / s.steps);
    out.push(solid([x0, s.y0, z0], [x1, top, z1], s.mat, false));
  }
  return out;
}

function fromBox(b: BoxDef): Solid {
  return solid(b.min, b.max, b.mat, !!b.pen, 'static', '', !!b.ghost);
}

export function compileMap(def: MapDef): CompiledMap {
  const W = def.grid[0].length * def.cell;
  const H = def.grid.length * def.cell;
  const bounds: Rect = { x0: -W / 2, z0: -H / 2, x1: W / 2, z1: H / 2 };
  const solids: Solid[] = [];
  solids.push(solid([bounds.x0, -1, bounds.z0], [bounds.x1, 0, bounds.z1], 'floor', false));
  solids.push(...gridBoxes(def));
  for (const s of def.stairs) solids.push(...stairsBoxes(s));
  for (const b of def.extra) solids.push(fromBox(b));
  const props: Solid[] = (def.props ?? []).map((pr) => solid([pr.p[0] - 0.33, pr.p[1], pr.p[2] - 0.33], [pr.p[0] + 0.33, pr.p[1] + 1.1, pr.p[2] + 0.33], 'metal', true, 'static', 'prop'));
  const doors: Solid[] = def.doors.map((d) => solid(d.min, d.max, 'metal', false, 'door', d.id));
  for (const d of doors) d.enabled = false; // doors start open
  const barriers: Solid[] = [
    ...def.barriers.atk.map((r) => solid([r.x0, 0, r.z0], [r.x1, 6, r.z1], 'trim', false, 'barrier', 'atk')),
    ...def.barriers.def.map((r) => solid([r.x0, 0, r.z0], [r.x1, 6, r.z1], 'trim', false, 'barrier', 'def')),
  ];
  const world = new CollisionWorld();
  for (const s of solids) world.addSolid(s);
  for (const s of props) world.addSolid(s);
  for (const s of doors) world.addSolid(s);
  for (const s of barriers) world.addSolid(s);
  world.build();
  return { def, solids, world, bounds, doors, barriers, props };
}

/** Name of the callout area containing a point. */
export function calloutAt(def: MapDef, x: number, y: number, z: number): string {
  for (const c of def.callouts) {
    if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && (c.minY === undefined || y >= c.minY)) return c.name;
  }
  return '';
}

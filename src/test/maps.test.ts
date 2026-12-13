import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../config/maps';
import { compileMap } from '../sim/MapCompile';
import { NavGraph } from '../ai/NavGraph';
import type { Body } from '../sim/Collision';
import type { P3 } from '../config/maps/types';

const v = (p: P3) => ({ x: p[0], y: p[1], z: p[2] });

for (const def of MAPS) {
  const map = compileMap(def);
  const t0 = Date.now();
  const nav = new NavGraph(map);
  const ms = Date.now() - t0;

  test(`${def.id}: grid rows are rectangular`, () => {
    const w = def.grid[0].length;
    for (const r of def.grid) assert.equal(r.length, w);
  });

  test(`${def.id}: nav graph builds quickly and is connected between spawns and sites`, () => {
    assert.ok(nav.nodes.length > 500, `nodes ${nav.nodes.length}`);
    assert.ok(ms < 8000, `nav build ${ms} ms`);
    const fromAtk = nav.reachable(v(def.spawns.atk.center));
    const defNode = nav.nearest(v(def.spawns.def.center));
    assert.ok(defNode && fromAtk.has(defNode.id), 'defender spawn reachable from attacker spawn');
    for (const s of def.sites) for (const p of s.plant) {
      const n = nav.nearest(v(p));
      assert.ok(n && fromAtk.has(n.id), `plant spot ${s.id} ${p} reachable`);
      assert.ok(nav.findPath(v(def.spawns.atk.center), v(p)), `path to ${s.id}`);
      assert.ok(nav.findPath(v(def.spawns.def.center), v(p)), `def path to ${s.id}`);
    }
  });

  test(`${def.id}: every strategy point sits on the nav graph`, () => {
    const st = def.strategy;
    const pts: P3[] = [];
    for (const k of ['A', 'B', 'C'] as const) {
      for (const route of st.staging[k] ?? []) pts.push(...route);
      pts.push(...(st.entry[k] ?? []));
      for (const h of st.postPlant[k] ?? []) pts.push(h.p);
      for (const h of st.defend[k] ?? []) pts.push(h.p);
    }
    for (const h of st.mid) pts.push(h.p);
    const fromAtk = nav.reachable(v(def.spawns.atk.center));
    for (const p of pts) {
      const n = nav.nearest(v(p));
      assert.ok(n, `node near ${p}`);
      const d = Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]);
      assert.ok(d < 1.6, `strategy point ${p} is ${d.toFixed(2)} m from nav (node ${n.x},${n.y},${n.z})`);
      assert.ok(fromAtk.has(n.id), `strategy point ${p} reachable`);
    }
  });

  test(`${def.id}: spawn areas are free of geometry`, () => {
    for (const sp of [def.spawns.atk, def.spawns.def]) {
      const [cx, , cz] = sp.center;
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
        const x = cx + dx * sp.half[0];
        const z = cz + dz * sp.half[1];
        assert.ok(map.world.isFree(x - 0.4, 0.05, z - 0.4, x + 0.4, 1.85, z + 0.4), `spawn ${x},${z}`);
      }
    }
  });

  test(`${def.id}: a body following a path reaches every site`, () => {
    for (const site of def.sites) {
      const path = nav.findPath(v(def.spawns.atk.center), v(site.plant[0]));
      assert.ok(path);
      const b: Body = { x: path[0].x, y: path[0].y + 0.01, z: path[0].z, vx: 0, vy: 0, vz: 0, halfW: 0.35, height: 1.8, onGround: true };
      // Barriers are irrelevant for this check.
      for (const s of map.barriers) s.enabled = false;
      let i = 0;
      for (let step = 0; step < 60 * 90 && i < path.length; step++) {
        const n = path[i];
        const dx = n.x - b.x;
        const dz = n.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.45 && Math.abs(n.y - b.y) < 1.0) {
          i++;
          continue;
        }
        b.vx = (dx / (d || 1)) * 5;
        b.vz = (dz / (d || 1)) * 5;
        b.vy -= 20 / 60;
        map.world.moveBody(b, 1 / 60, 0.45);
      }
      for (const s of map.barriers) s.enabled = true;
      assert.equal(i, path.length, `${site.id}: stuck at node ${i}/${path.length} body ${b.x.toFixed(2)},${b.y.toFixed(2)},${b.z.toFixed(2)}`);
    }
  });
}

test('foundry: the catwalk is reachable by stairs', () => {
  const def = MAPS[0];
  const map = compileMap(def);
  const nav = new NavGraph(map);
  const path = nav.findPath(v(def.spawns.atk.center), { x: -32, y: 2.6, z: 0 });
  assert.ok(path);
  const end = path[path.length - 1];
  assert.ok(Math.abs(end.y - 2.6) < 0.05, `end y ${end.y}`);
});

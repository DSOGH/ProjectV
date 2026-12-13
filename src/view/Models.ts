import * as THREE from 'three';
import type { WeaponDef } from '../config/weapons';

/** Shared geometry/material cache so bots and effects reuse GPU resources. */
export class AssetCache {
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats = new Map<string, THREE.Material>();

  box(w: number, h: number, d: number): THREE.BufferGeometry {
    const k = `b${w},${h},${d}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      this.geos.set(k, g);
    }
    return g;
  }

  cyl(r: number, h: number, seg = 10): THREE.BufferGeometry {
    const k = `c${r},${h},${seg}`;
    let g = this.geos.get(k);
    if (!g) {
      g = new THREE.CylinderGeometry(r, r, h, seg);
      this.geos.set(k, g);
    }
    return g;
  }

  std(color: number, rough = 0.7, metal = 0.2, emissive = 0): THREE.MeshStandardMaterial {
    const k = `s${color},${rough},${metal},${emissive}`;
    let m = this.mats.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: emissive ? 1 : 0 });
      this.mats.set(k, m);
    }
    return m as THREE.MeshStandardMaterial;
  }

  dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.geos.clear();
    this.mats.clear();
  }
}

export interface GunRig {
  root: THREE.Group;
  mag: THREE.Object3D;
  muzzle: THREE.Object3D;
}

/** Procedural low-poly weapon model with named parts (receiver, barrel, mag, stock, sight). */
export function buildGun(def: WeaponDef, cache: AssetCache, accent: number): GunRig {
  const root = new THREE.Group();
  const body = cache.std(0x2a2f36, 0.55, 0.5);
  const dark = cache.std(0x15181c, 0.6, 0.4);
  const acc = cache.std(accent, 0.4, 0.3, 0);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const mag = new THREE.Group();
  const muzzle = new THREE.Object3D();
  if (def.category === 'melee') {
    add(cache.box(0.03, 0.035, 0.12), dark, 0, 0, 0.02);
    const blade = add(cache.box(0.01, 0.04, 0.2), cache.std(0xc9ccd2, 0.25, 0.9), 0, 0.005, -0.14);
    blade.rotation.x = 0.05;
    add(cache.box(0.035, 0.012, 0.02), acc, 0, 0.0, -0.04);
    muzzle.position.set(0, 0, -0.25);
    root.add(muzzle, mag);
    return { root, mag, muzzle };
  }
  const isPistol = def.category === 'sidearm';
  const len = isPistol ? 0.2 : def.category === 'sniper' ? 0.62 : def.category === 'smg' ? 0.36 : 0.48;
  // receiver
  add(cache.box(0.05, isPistol ? 0.06 : 0.07, len * 0.55), body, 0, 0, 0);
  // barrel
  const bl = isPistol ? len * 0.45 : len * 0.55;
  const barrel = add(cache.cyl(def.suppressed ? 0.022 : 0.014, bl, 8), def.suppressed ? dark : body, 0, 0.012, -len * 0.27 - bl / 2);
  barrel.rotation.x = Math.PI / 2;
  // accent rail
  add(cache.box(0.052, 0.01, len * 0.4), acc, 0, isPistol ? 0.034 : 0.04, -0.02);
  // grip
  const grip = add(cache.box(0.04, 0.1, 0.045), dark, 0, -0.07, isPistol ? 0.04 : 0.08);
  grip.rotation.x = 0.25;
  // mag
  const magH = isPistol ? 0.0 : def.category === 'sniper' ? 0.06 : 0.12;
  if (magH > 0) {
    add(cache.box(0.035, magH, 0.05), dark, 0, -magH / 2 - 0.03, 0, mag);
    mag.rotation.x = def.id === 'ironclad' ? 0.22 : 0.05;
  } else {
    add(cache.box(0.032, 0.02, 0.04), dark, 0, -0.12, 0.05, mag);
  }
  mag.position.set(0, 0, isPistol ? 0 : -0.06);
  root.add(mag);
  if (!isPistol) {
    // stock
    add(cache.box(0.04, 0.07, 0.16), body, 0, -0.02, len * 0.27 + 0.08);
    // sight / scope
    if (def.category === 'sniper') {
      const scope = add(cache.cyl(0.025, 0.2, 10), dark, 0, 0.065, -0.02);
      scope.rotation.x = Math.PI / 2;
    } else add(cache.box(0.03, 0.03, 0.05), dark, 0, 0.055, 0.02);
    // handguard
    add(cache.box(0.055, 0.055, len * 0.3), body, 0, 0, -len * 0.35);
  }
  muzzle.position.set(0, 0.012, -len * 0.27 - bl - 0.01);
  root.add(muzzle);
  return { root, mag, muzzle };
}

export interface ActorModel {
  root: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armR: THREE.Group;
  gunSlot: THREE.Group;
  teamMats: THREE.MeshStandardMaterial[];
}

/** Low-poly humanoid (body parts pivot for a simple walk cycle). */
export function buildActorModel(cache: AssetCache, teamColor: number): ActorModel {
  const root = new THREE.Group();
  const team = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.6, metalness: 0.1, emissive: teamColor, emissiveIntensity: 0.12 });
  const suit = cache.std(0x262c35, 0.8, 0.1);
  const skin = cache.std(0x3b4048, 0.5, 0.3);
  const visor = new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.9, roughness: 0.3 });
  const torso = new THREE.Mesh(cache.box(0.46, 0.6, 0.26), team);
  torso.position.y = 1.18;
  torso.castShadow = true;
  root.add(torso);
  const vest = new THREE.Mesh(cache.box(0.48, 0.3, 0.28), suit);
  vest.position.y = 1.06;
  root.add(vest);
  const head = new THREE.Group();
  head.position.y = 1.62;
  const skull = new THREE.Mesh(cache.box(0.24, 0.26, 0.26), skin);
  skull.castShadow = true;
  head.add(skull);
  const vis = new THREE.Mesh(cache.box(0.2, 0.06, 0.04), visor);
  vis.position.set(0, 0.02, -0.13);
  head.add(vis);
  root.add(head);
  const leg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.86, 0);
    const m = new THREE.Mesh(cache.box(0.17, 0.86, 0.2), suit);
    m.position.y = -0.43;
    m.castShadow = true;
    g.add(m);
    root.add(g);
    return g;
  };
  const legL = leg(-0.12);
  const legR = leg(0.12);
  const armR = new THREE.Group();
  armR.position.set(0.18, 1.4, 0);
  const arm = new THREE.Mesh(cache.box(0.12, 0.12, 0.5), team);
  arm.position.set(0, -0.08, -0.22);
  armR.add(arm);
  const gunSlot = new THREE.Group();
  gunSlot.position.set(-0.08, -0.08, -0.45);
  armR.add(gunSlot);
  root.add(armR);
  const armL = new THREE.Mesh(cache.box(0.11, 0.11, 0.45), team);
  armL.position.set(-0.2, 1.33, -0.2);
  armL.rotation.y = -0.5;
  root.add(armL);
  return { root, torso, head, legL, legR, armR, gunSlot, teamMats: [team, visor] };
}

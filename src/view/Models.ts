import * as THREE from 'three';
import type { WeaponDef, WeaponId } from '../config/weapons';

// ---------------------------------------------------------------------------------------
// Geometry merging: each rig part is ONE mesh built from many vertex-coloured primitives,
// so a character is ~12 draw calls and a weapon ~6, all sharing a single material.
// ---------------------------------------------------------------------------------------

export class PartBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private nm = new THREE.Matrix3();

  add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.m.compose(this.v.set(x, y, z), this.q, this.s.set(sx, sy, sz));
    this.nm.getNormalMatrix(this.m);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    this.c.setHex(color);
    const tmp = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      tmp.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(this.m);
      this.pos.push(tmp.x, tmp.y, tmp.z);
      tmp.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(this.nm).normalize();
      this.nor.push(tmp.x, tmp.y, tmp.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    if (g !== geo) g.dispose();
    return this;
  }

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    const g = new THREE.BoxGeometry(w, h, d);
    this.add(g, color, x, y, z, rx, ry, rz);
    g.dispose();
    return this;
  }

  cyl(rt: number, rb: number, h: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 10): this {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.add(g, color, x, y, z, rx, ry, rz);
    g.dispose();
    return this;
  }

  sphere(r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 12): this {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.6));
    this.add(g, color, x, y, z, 0, 0, 0, sx, sy, sz);
    g.dispose();
    return this;
  }

  capsule(r: number, len: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    const g = new THREE.CapsuleGeometry(r, len, 4, 10);
    this.add(g, color, x, y, z, rx, ry, rz);
    g.dispose();
    return this;
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Shared materials / geometries owned by one scene. */
export class AssetCache {
  readonly vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 });
  readonly vcGun = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.55 });
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats = new Map<string, THREE.Material>();

  geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geos.get(key);
    if (!g) {
      g = make();
      this.geos.set(key, g);
    }
    return g;
  }

  glow(color: number): THREE.MeshStandardMaterial {
    const k = `glow${color}`;
    let m = this.mats.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1 });
      this.mats.set(k, m);
    }
    return m as THREE.MeshStandardMaterial;
  }

  box(w: number, h: number, d: number): THREE.BufferGeometry {
    return this.geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  }

  cyl(r: number, h: number, seg = 10): THREE.BufferGeometry {
    return this.geo(`c${r},${h},${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg));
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
    this.vc.dispose();
    this.vcGun.dispose();
    this.geos.clear();
    this.mats.clear();
  }
}

// ---------------------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------------------

export interface GunRig {
  root: THREE.Group;
  mag: THREE.Object3D;
  muzzle: THREE.Object3D;
  /** Where the support hand grips (local to root). */
  support: THREE.Vector3;
  /** Rest position of the mag group. */
  magHome: THREE.Vector3;
}

interface GunSpec {
  kind: 'pistol' | 'smg' | 'rifle' | 'sniper' | 'shotgunPistol' | 'revolver' | 'melee';
  len: number;
  barrel: number;
  suppressor?: boolean;
  mag: 'pistol' | 'straight' | 'curved' | 'box' | 'long' | 'none';
  stock: 'full' | 'skeleton' | 'thumbhole' | 'none';
  optic: 'iron' | 'dot' | 'scope' | 'none';
  body: number;
  trim: number;
}

const GUNMETAL = 0x2c3138;
const BLACK = 0x15181d;
const SPECS: Record<WeaponId, GunSpec> = {
  pike: { kind: 'pistol', len: 0.19, barrel: 0.02, mag: 'pistol', stock: 'none', optic: 'iron', body: 0x3a3f46, trim: 0xff5a4e },
  scatter: { kind: 'shotgunPistol', len: 0.2, barrel: 0.12, mag: 'none', stock: 'none', optic: 'none', body: 0x5a4636, trim: 0xb08050 },
  wasp: { kind: 'pistol', len: 0.21, barrel: 0.03, mag: 'long', stock: 'none', optic: 'iron', body: 0x4a3f2a, trim: 0xffb547 },
  whisper: { kind: 'pistol', len: 0.2, barrel: 0.02, suppressor: true, mag: 'pistol', stock: 'none', optic: 'iron', body: 0x2f3a40, trim: 0x2ec4b6 },
  marshal: { kind: 'revolver', len: 0.22, barrel: 0.14, mag: 'none', stock: 'none', optic: 'iron', body: 0x5c6168, trim: 0x8a5a3a },
  hornet: { kind: 'smg', len: 0.3, barrel: 0.08, mag: 'straight', stock: 'skeleton', optic: 'dot', body: 0x404850, trim: 0xffb547 },
  wraith: { kind: 'smg', len: 0.34, barrel: 0.05, suppressor: true, mag: 'straight', stock: 'full', optic: 'dot', body: 0x262c33, trim: 0x7c6cff },
  mastiff: { kind: 'rifle', len: 0.4, barrel: 0.14, mag: 'box', stock: 'full', optic: 'dot', body: 0x55604a, trim: 0xd9c38c },
  warden: { kind: 'rifle', len: 0.46, barrel: 0.26, mag: 'box', stock: 'thumbhole', optic: 'scope', body: 0x3e4a57, trim: 0xefebe4 },
  halcyon: { kind: 'rifle', len: 0.44, barrel: 0.08, suppressor: true, mag: 'straight', stock: 'full', optic: 'dot', body: 0x2e3540, trim: 0x2ec4b6 },
  ironclad: { kind: 'rifle', len: 0.44, barrel: 0.2, mag: 'curved', stock: 'full', optic: 'iron', body: 0x6b4a32, trim: 0xff5a4e },
  longbow: { kind: 'sniper', len: 0.5, barrel: 0.42, mag: 'box', stock: 'thumbhole', optic: 'scope', body: 0x3b463a, trim: 0xffb547 },
  blade: { kind: 'melee', len: 0.1, barrel: 0, mag: 'none', stock: 'none', optic: 'none', body: 0x20242a, trim: 0xff5a4e },
};

/**
 * Procedural weapon with real silhouettes per class. Local frame: +Y up, −Z forward,
 * origin at the top of the pistol grip (where the firing hand sits).
 */
export function buildGun(def: WeaponDef, cache: AssetCache): GunRig {
  const sp = SPECS[def.id];
  const key = `gun:${def.id}`;
  const root = new THREE.Group();
  const mat = cache.vcGun;
  const part = (name: string, make: (b: PartBuilder) => void) => {
    const g = cache.geo(`${key}:${name}`, () => {
      const b = new PartBuilder();
      make(b);
      return b.build();
    });
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    return m;
  };
  const muzzle = new THREE.Object3D();
  const mag = new THREE.Group();
  const support = new THREE.Vector3();

  if (sp.kind === 'melee') {
    root.add(part('blade', (b) => {
      b.box(0.034, 0.03, 0.12, BLACK, 0, -0.01, 0.03)
        .box(0.03, 0.01, 0.13, 0x30353c, 0, 0.012, 0.03)
        .box(0.07, 0.02, 0.022, sp.trim, 0, 0.0, -0.035)
        .box(0.006, 0.05, 0.2, 0xd8dce2, 0, 0.0, -0.15)
        .box(0.007, 0.02, 0.06, 0xd8dce2, 0, -0.016, -0.24, 0.5, 0, 0)
        .box(0.008, 0.008, 0.18, sp.trim, 0, 0.024, -0.14);
    }));
    muzzle.position.set(0, 0, -0.3);
    root.add(muzzle, mag);
    return { root, mag, muzzle, support: support.set(0, -0.05, 0.05), magHome: new THREE.Vector3() };
  }

  const { len, barrel, body, trim } = sp;
  const handgun = sp.kind === 'pistol' || sp.kind === 'shotgunPistol' || sp.kind === 'revolver';
  root.add(part('receiver', (b) => {
    // grip
    b.box(0.034, 0.11, 0.05, BLACK, 0, -0.06, 0.012, 0.22, 0, 0);
    // trigger guard
    b.box(0.01, 0.008, 0.05, BLACK, 0, -0.03, -0.035);
    b.box(0.01, 0.03, 0.008, BLACK, 0, -0.018, -0.06);
    if (handgun) {
      // slide / frame
      b.box(0.034, 0.04, len, body, 0, 0.02, -len / 2 + 0.035);
      b.box(0.03, 0.02, len * 0.9, GUNMETAL, 0, -0.005, -len / 2 + 0.03);
      for (let i = 0; i < 4; i++) b.box(0.036, 0.024, 0.004, BLACK, 0, 0.022, 0.02 - i * 0.012);
      b.box(0.036, 0.006, len * 0.5, trim, 0, 0.0, -len / 2 + 0.03);
      if (sp.kind === 'revolver') {
        b.cyl(0.026, 0.026, 0.05, GUNMETAL, 0, 0.012, -0.03, Math.PI / 2, 0, 0, 8);
        b.box(0.03, 0.03, 0.05, body, 0, 0.026, 0.02);
      }
      if (sp.kind === 'shotgunPistol') b.box(0.05, 0.03, len, body, 0, 0.02, -len / 2 + 0.035);
    } else {
      // upper + lower receiver
      b.box(0.046, 0.05, len * 0.62, body, 0, 0.02, -len * 0.18);
      b.box(0.042, 0.035, len * 0.5, GUNMETAL, 0, -0.02, -len * 0.16);
      // ejection port + trim line
      b.box(0.048, 0.014, 0.05, BLACK, 0.002, 0.026, -0.05);
      b.box(0.048, 0.006, len * 0.55, trim, 0, 0.0, -len * 0.18);
      // top rail
      b.box(0.022, 0.01, len * 0.55, BLACK, 0, 0.05, -len * 0.18);
      for (let i = 0; i < 8; i++) b.box(0.026, 0.006, 0.006, BLACK, 0, 0.056, -0.02 - i * len * 0.065);
      if (sp.kind === 'sniper') b.cyl(0.008, 0.008, 0.05, 0xb0b4ba, 0.04, 0.03, 0.0, 0, 0, Math.PI / 2, 6).sphere(0.012, BLACK, 0.065, 0.03, 0.0);
    }
  }));

  // barrel + handguard
  const front = handgun ? -len + 0.035 : -len * 0.49;
  root.add(part('barrel', (b) => {
    if (sp.kind === 'shotgunPistol') {
      b.cyl(0.012, 0.012, barrel + 0.1, GUNMETAL, -0.012, 0.022, front + 0.03 - barrel / 2, Math.PI / 2, 0, 0, 8);
      b.cyl(0.012, 0.012, barrel + 0.1, GUNMETAL, 0.012, 0.022, front + 0.03 - barrel / 2, Math.PI / 2, 0, 0, 8);
      return;
    }
    const by = handgun ? 0.022 : 0.024;
    b.cyl(0.009, 0.009, barrel + 0.04, GUNMETAL, 0, by, front - barrel / 2 + 0.02, Math.PI / 2, 0, 0, 8);
    if (sp.suppressor) b.cyl(0.02, 0.02, 0.15, BLACK, 0, by, front - barrel - 0.07, Math.PI / 2, 0, 0, 12).cyl(0.021, 0.021, 0.012, trim, 0, by, front - barrel - 0.01, Math.PI / 2, 0, 0, 12);
    else if (!handgun) b.cyl(0.013, 0.011, 0.04, BLACK, 0, by, front - barrel - 0.015, Math.PI / 2, 0, 0, 6);
    if (!handgun) {
      // handguard with vents
      const hl = Math.min(len * 0.45, 0.22);
      b.box(0.05, 0.05, hl, sp.kind === 'sniper' ? body : 0x23282e, 0, 0.018, front - hl / 2 + 0.01);
      for (let i = 0; i < 4; i++) b.box(0.052, 0.008, 0.024, BLACK, 0, 0.018, front - 0.03 - i * hl * 0.22);
      if (sp.kind === 'sniper') b.box(0.01, 0.05, 0.01, BLACK, 0.02, -0.02, front - hl + 0.03, 0.4, 0, 0.3).box(0.01, 0.05, 0.01, BLACK, -0.02, -0.02, front - hl + 0.03, 0.4, 0, -0.3);
    }
  }));
  if (handgun) support.set(-0.005, -0.075, 0.0);
  else support.set(0, -0.025, front - 0.06);

  // stock
  if (sp.stock !== 'none') {
    root.add(part('stock', (b) => {
      if (sp.stock === 'skeleton') {
        b.box(0.012, 0.012, 0.18, GUNMETAL, 0, 0.02, 0.12).box(0.012, 0.012, 0.18, GUNMETAL, 0, -0.03, 0.12).box(0.03, 0.07, 0.014, BLACK, 0, -0.005, 0.21);
      } else if (sp.stock === 'thumbhole') {
        b.box(0.04, 0.035, 0.24, body, 0, 0.022, 0.14).box(0.04, 0.035, 0.1, body, 0, -0.05, 0.2, -0.4, 0, 0).box(0.042, 0.1, 0.03, BLACK, 0, -0.01, 0.26);
      } else {
        b.box(0.03, 0.03, 0.08, GUNMETAL, 0, 0.02, 0.05).box(0.04, 0.075, 0.17, body, 0, 0.0, 0.16).box(0.044, 0.085, 0.02, BLACK, 0, -0.002, 0.25).box(0.042, 0.008, 0.12, trim, 0, 0.036, 0.16);
      }
    }));
  }

  // optic
  if (sp.optic !== 'none') {
    root.add(part('optic', (b) => {
      const y = handgun ? 0.044 : 0.064;
      if (sp.optic === 'iron') {
        b.box(0.02, 0.014, 0.01, BLACK, 0, y, handgun ? 0.02 : 0.0).box(0.006, 0.016, 0.006, BLACK, 0, y, handgun ? -len + 0.05 : front - 0.02);
      } else if (sp.optic === 'dot') {
        b.box(0.03, 0.012, 0.06, BLACK, 0, y, -0.06).box(0.034, 0.03, 0.008, GUNMETAL, 0, y + 0.02, -0.09).box(0.034, 0.03, 0.008, GUNMETAL, 0, y + 0.02, -0.03).box(0.004, 0.03, 0.06, GUNMETAL, 0.016, y + 0.02, -0.06).box(0.004, 0.03, 0.06, GUNMETAL, -0.016, y + 0.02, -0.06);
      } else {
        b.cyl(0.022, 0.022, 0.2, BLACK, 0, y + 0.03, -0.08, Math.PI / 2, 0, 0, 12)
          .cyl(0.03, 0.022, 0.05, BLACK, 0, y + 0.03, -0.2, Math.PI / 2, 0, 0, 12)
          .cyl(0.027, 0.022, 0.04, BLACK, 0, y + 0.03, 0.03, Math.PI / 2, 0, 0, 12)
          .box(0.016, 0.03, 0.02, GUNMETAL, 0, y + 0.0, -0.04).box(0.016, 0.03, 0.02, GUNMETAL, 0, y, -0.13)
          .cyl(0.008, 0.008, 0.02, trim, 0, y + 0.06, -0.08, 0, 0, 0, 8);
      }
    }));
  }

  // magazine (animated part)
  if (sp.mag !== 'none') {
    const m = new THREE.Mesh(cache.geo(`${key}:mag`, () => {
      const b = new PartBuilder();
      switch (sp.mag) {
        case 'pistol': b.box(0.028, 0.012, 0.042, BLACK, 0, -0.115, 0.03, 0.22, 0, 0); break;
        case 'long': b.box(0.028, 0.09, 0.04, BLACK, 0, -0.14, 0.045, 0.22, 0, 0).box(0.03, 0.01, 0.044, sp.trim, 0, -0.18, 0.055, 0.22, 0, 0); break;
        case 'straight': b.box(0.028, 0.13, 0.045, BLACK, 0, -0.065, 0, 0.08, 0, 0).box(0.03, 0.012, 0.05, sp.trim, 0, -0.13, 0.006, 0.08, 0, 0); break;
        case 'curved':
          b.box(0.03, 0.07, 0.05, 0x3a2a1e, 0, -0.04, 0, 0.12, 0, 0).box(0.03, 0.07, 0.05, 0x3a2a1e, 0, -0.1, -0.018, 0.4, 0, 0).box(0.032, 0.012, 0.054, BLACK, 0, -0.135, -0.034, 0.4, 0, 0);
          break;
        case 'box': b.box(0.034, 0.07, 0.07, BLACK, 0, -0.035, 0).box(0.036, 0.01, 0.072, sp.trim, 0, -0.07, 0); break;
        default: break;
      }
      return b.build();
    }), mat);
    mag.add(m);
  }
  const magHome = new THREE.Vector3(0, handgun ? 0 : -0.005, handgun ? 0 : -len * 0.12);
  mag.position.copy(magHome);
  root.add(mag);
  muzzle.position.set(0, handgun ? 0.022 : 0.024, front - barrel - (sp.suppressor ? 0.15 : 0.03));
  root.add(muzzle);
  return { root, mag, muzzle, support, magHome };
}

// ---------------------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------------------

export interface Colourway {
  armor: number;
  suit: number;
  pack: number;
  visor: number;
  skin: number;
}

export const COLOURWAYS: { atk: Colourway; def: Colourway } = {
  atk: { armor: 0xd9473c, suit: 0x2a2b31, pack: 0x4a4436, visor: 0xffb547, skin: 0x8a5a44 },
  def: { armor: 0x1f9e93, suit: 0x3a4652, pack: 0x8e8670, visor: 0x9ff3ff, skin: 0x6b4a3a },
};

export interface ActorModel {
  root: THREE.Group;
  pelvis: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  armR: THREE.Group;
  foreR: THREE.Group;
  armL: THREE.Group;
  foreL: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  gunSlot: THREE.Group;
  side: 'atk' | 'def';
}

/**
 * Original armoured operator: helmet with visor, plated torso, shoulder pads, backpack,
 * jointed limbs. Proportions match the sim hitboxes (head centre 1.64 m, torso 0.76–1.54 m).
 */
export function buildActorModel(cache: AssetCache, side: 'atk' | 'def'): ActorModel {
  const c = COLOURWAYS[side];
  const k = `actor:${side}`;
  const mat = cache.vc;
  const mesh = (name: string, make: (b: PartBuilder) => void) => {
    const m = new THREE.Mesh(cache.geo(`${k}:${name}`, () => {
      const b = new PartBuilder();
      make(b);
      return b.build();
    }), mat);
    m.castShadow = true;
    return m;
  };
  const g = (x: number, y: number, z: number, child?: THREE.Object3D) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    if (child) o.add(child);
    return o;
  };
  const root = new THREE.Group();
  const pelvis = g(0, 0.95, 0, mesh('pelvis', (b) => {
    b.box(0.34, 0.2, 0.22, c.suit, 0, -0.02, 0).box(0.36, 0.05, 0.24, 0x1b1d22, 0, 0.05, 0).box(0.08, 0.05, 0.03, c.armor, 0, 0.05, -0.125)
      .box(0.06, 0.12, 0.1, 0x1b1d22, 0.2, -0.04, 0).box(0.06, 0.12, 0.1, 0x1b1d22, -0.2, -0.04, 0);
  }));
  root.add(pelvis);
  const chest = g(0, 0.05, 0, mesh('chest', (b) => {
    b.box(0.4, 0.5, 0.24, c.suit, 0, 0.27, 0)
      .box(0.42, 0.3, 0.08, c.armor, 0, 0.36, -0.11, -0.05, 0, 0)
      .box(0.36, 0.14, 0.06, c.armor, 0, 0.13, -0.11)
      .box(0.38, 0.02, 0.085, 0x1b1d22, 0, 0.22, -0.115)
      .box(0.12, 0.08, 0.04, 0x1b1d22, -0.1, 0.4, -0.16).box(0.12, 0.08, 0.04, 0x1b1d22, 0.1, 0.4, -0.16)
      .box(0.42, 0.26, 0.06, c.armor, 0, 0.35, 0.12)
      .sphere(0.11, c.armor, 0.25, 0.46, 0, 1, 0.75, 1.1)
      .sphere(0.11, c.armor, -0.25, 0.46, 0, 1, 0.75, 1.1)
      .box(0.32, 0.38, 0.16, c.pack, 0, 0.3, 0.22)
      .box(0.28, 0.1, 0.06, 0x1b1d22, 0, 0.18, 0.31)
      .cyl(0.03, 0.03, 0.3, 0x1b1d22, 0.13, 0.44, 0.3, 0, 0, 0, 6)
      .box(0.08, 0.02, 0.02, c.visor, -0.1, 0.42, 0.305)
      .box(0.16, 0.06, 0.16, c.suit, 0, 0.52, 0);
  }));
  pelvis.add(chest);
  const head = g(0, 0.55, 0, mesh('head', (b) => {
    b.cyl(0.055, 0.06, 0.08, c.skin, 0, 0.03, 0, 0, 0, 0, 8)
      .sphere(0.15, c.suit, 0, 0.09, 0.0, 1, 1.0, 1.08, 14)
      .sphere(0.152, c.armor, 0, 0.13, 0.01, 1, 0.62, 1.06, 14)
      .box(0.24, 0.02, 0.24, 0x1b1d22, 0, 0.08, 0.01)
      .box(0.05, 0.08, 0.05, 0x1b1d22, 0.15, 0.06, 0).box(0.05, 0.08, 0.05, 0x1b1d22, -0.15, 0.06, 0);
  }));
  const visor = new THREE.Mesh(cache.geo('visor', () => {
    const b = new PartBuilder();
    b.box(0.22, 0.065, 0.05, 0xffffff, 0, 0.07, -0.125).box(0.17, 0.03, 0.05, 0xffffff, 0, 0.03, -0.13);
    return b.build();
  }), cache.glow(c.visor));
  head.add(visor);
  chest.add(head);
  // arms: shoulder → elbow → hand, posed holding a rifle
  const arm = (sx: number) => {
    const upper = g(sx * 0.25, 0.46, 0, mesh('upper', (b) => {
      b.capsule(0.06, 0.2, c.suit, 0, -0.13, 0).box(0.1, 0.08, 0.1, 0x1b1d22, 0, -0.06, 0);
    }));
    const fore = g(0, -0.27, 0, mesh('fore', (b) => {
      b.capsule(0.052, 0.18, c.suit, 0, -0.12, 0).box(0.1, 0.1, 0.1, 0x1b1d22, 0, -0.14, 0).box(0.07, 0.09, 0.09, 0x23252b, 0, -0.27, 0).box(0.03, 0.06, 0.06, 0x23252b, 0.03, -0.25, -0.04);
    }));
    upper.add(fore);
    chest.add(upper);
    return { upper, fore };
  };
  const r = arm(1);
  const l = arm(-1);
  const leg = (sx: number) => {
    const thigh = g(sx * 0.11, -0.06, 0, mesh('thigh', (b) => {
      b.capsule(0.085, 0.28, c.suit, 0, -0.2, 0).box(0.09, 0.12, 0.06, 0x1b1d22, sx * 0.07, -0.22, 0);
    }));
    const shin = g(0, -0.42, 0, mesh('shin', (b) => {
      b.capsule(0.07, 0.28, c.suit, 0, -0.2, 0).box(0.13, 0.12, 0.06, c.armor, 0, -0.02, -0.06).box(0.12, 0.1, 0.26, 0x1b1d22, 0, -0.4, -0.04).box(0.124, 0.03, 0.27, 0x0e0f12, 0, -0.44, -0.04);
    }));
    thigh.add(shin);
    pelvis.add(thigh);
    return { thigh, shin };
  };
  const lt = leg(-1);
  const rt = leg(1);
  const gunSlot = new THREE.Group();
  gunSlot.position.set(0.1, 0.3, -0.32);
  chest.add(gunSlot);
  return { root, pelvis, chest, head, armR: r.upper, foreR: r.fore, armL: l.upper, foreL: l.fore, thighL: lt.thigh, shinL: lt.shin, thighR: rt.thigh, shinR: rt.shin, gunSlot, side };
}

export interface PoseState {
  /** Walk phase (radians). */
  phase: number;
  speed: number;
  crouch: number;
  pitch: number;
  /** 0..1 recoil kick. */
  fire: number;
  airborne: boolean;
}

/** Procedural animation: idle / walk / run / crouch / aim / shoot on the part rig. */
export function poseActor(m: ActorModel, s: PoseState): void {
  const c = s.crouch;
  const run = Math.min(1, s.speed / 5.4);
  const sw = Math.sin(s.phase);
  const amp = 0.25 + run * 0.45;
  m.pelvis.position.y = 0.95 - 0.54 * c + Math.abs(Math.cos(s.phase)) * 0.03 * run;
  const legSwing = s.airborne ? 0 : sw * amp * (1 - c * 0.6);
  m.thighL.rotation.x = 1.25 * c + legSwing + (s.airborne ? 0.5 : 0);
  m.thighR.rotation.x = 1.25 * c - legSwing + (s.airborne ? 0.2 : 0);
  m.shinL.rotation.x = -2.15 * c - Math.max(0, -Math.sin(s.phase - 0.6)) * amp * 1.2 - (s.airborne ? 0.8 : 0);
  m.shinR.rotation.x = -2.15 * c - Math.max(0, Math.sin(s.phase - 0.6)) * amp * 1.2 - (s.airborne ? 0.4 : 0);
  m.chest.rotation.x = -0.12 * run - 0.25 * c + s.pitch * 0.45;
  m.chest.rotation.y = sw * 0.05 * run;
  m.head.rotation.x = s.pitch * 0.4 + 0.12 * run;
  // weapon-holding arms
  const kick = s.fire * 0.12;
  m.armR.rotation.set(0.95 - kick, 0, -0.12);
  m.foreR.rotation.set(0.75, 0, 0);
  m.armL.rotation.set(1.15 - kick, 0, 0.45);
  m.foreL.rotation.set(0.55, 0, 0);
  m.gunSlot.position.z = -0.32 + s.fire * 0.04;
}

// ---------------------------------------------------------------------------------------
// First-person arms
// ---------------------------------------------------------------------------------------

export interface ArmsRig {
  root: THREE.Group;
  right: THREE.Group;
  left: THREE.Group;
}

/** Gloved hands + forearms for the viewmodel (team-neutral sleeve with a coral cuff). */
export function buildArms(cache: AssetCache): ArmsRig {
  const mk = (name: string, mirror: number) => {
    const grp = new THREE.Group();
    const m = new THREE.Mesh(cache.geo(`arms:${name}`, () => {
      const b = new PartBuilder();
      // forearm runs from the hand (origin) back toward the camera (+Z) and down
      b.capsule(0.04, 0.32, 0x2f3a46, mirror * 0.02, -0.09, 0.24, Math.PI / 2 - 0.45, 0, 0)
        .cyl(0.047, 0.044, 0.07, 0x1d242c, mirror * 0.01, -0.035, 0.09, Math.PI / 2 - 0.45, 0, 0, 10)
        .box(0.05, 0.012, 0.03, 0xff5a4e, mirror * 0.01, -0.012, 0.1, -0.45, 0, 0)
        // glove: palm wrapped around the grip, knuckle guard, thumb
        .box(0.062, 0.07, 0.075, 0x4a4036, 0, -0.03, 0.0)
        .box(0.066, 0.022, 0.07, 0x2a2420, 0, 0.012, -0.004)
        .box(0.064, 0.05, 0.028, 0x5a4e42, 0, -0.035, -0.045)
        .box(0.022, 0.026, 0.055, 0x4a4036, mirror * -0.036, 0.005, -0.025, 0, mirror * 0.4, 0);
      return b.build();
    }), cache.vc);
    grp.add(m);
    return grp;
  };
  const root = new THREE.Group();
  const right = mk('right', 1);
  const left = mk('left', -1);
  root.add(right, left);
  return { root, right, left };
}

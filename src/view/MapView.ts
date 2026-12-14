import * as THREE from 'three';
import type { MapTheme, MatTag } from '../config/maps/types';
import type { CompiledMap } from '../sim/MapCompile';
import type { Solid } from '../sim/Collision';

type Painter = (g: CanvasRenderingContext2D, n: number) => void;

function canvasTexture(n: number, paint: Painter): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  paint(g, n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function speckle(g: CanvasRenderingContext2D, n: number, count: number, lo: number, hi: number, alpha = 1): void {
  for (let i = 0; i < count; i++) {
    const v = lo + Math.floor(Math.random() * (hi - lo));
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = 1 + Math.random() * 2.5;
    g.fillRect(Math.random() * n, Math.random() * n, s, s);
  }
}

const PAINTERS: Record<string, Painter> = {
  wall: (g, n) => {
    g.fillStyle = '#c9c6c0';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 2600, 150, 230);
    // poured-concrete panels with tie holes
    g.strokeStyle = 'rgba(40,40,40,0.55)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, n, n);
    g.beginPath();
    g.moveTo(0, n / 2);
    g.lineTo(n, n / 2);
    g.stroke();
    g.fillStyle = 'rgba(50,50,50,0.6)';
    for (const [x, y] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      g.beginPath();
      g.arc(x * n, y * n, 3, 0, Math.PI * 2);
      g.fill();
    }
    const grad = g.createLinearGradient(0, 0, 0, n);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(60,45,35,0.18)');
    g.fillStyle = grad;
    g.fillRect(0, 0, n, n);
  },
  floor: (g, n) => {
    g.fillStyle = '#bdb8b0';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 3000, 140, 220);
    g.strokeStyle = 'rgba(30,30,30,0.5)';
    g.lineWidth = 2;
    for (let i = 0; i <= 2; i++) {
      g.beginPath();
      g.moveTo((i * n) / 2, 0);
      g.lineTo((i * n) / 2, n);
      g.moveTo(0, (i * n) / 2);
      g.lineTo(n, (i * n) / 2);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(70,60,50,0.08)';
      g.beginPath();
      g.arc(Math.random() * n, Math.random() * n, 10 + Math.random() * 30, 0, Math.PI * 2);
      g.fill();
    }
  },
  metal: (g, n) => {
    g.fillStyle = '#9aa3ad';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 900, 120, 200, 0.5);
    // diamond plate
    g.fillStyle = 'rgba(255,255,255,0.22)';
    const st = n / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      g.save();
      g.translate(x * st + (y % 2) * st * 0.5 + st * 0.25, y * st + st * 0.5);
      g.rotate(y % 2 ? 0.7 : -0.7);
      g.fillRect(-st * 0.22, -2, st * 0.44, 4);
      g.restore();
    }
    g.strokeStyle = 'rgba(20,24,30,0.6)';
    g.lineWidth = 3;
    g.strokeRect(1, 1, n - 2, n - 2);
    g.fillStyle = 'rgba(30,30,30,0.7)';
    for (const [x, y] of [[6, 6], [n - 6, 6], [6, n - 6], [n - 6, n - 6]]) {
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  },
  crate: (g, n) => {
    g.fillStyle = '#b08a5a';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? 'rgba(90,60,30,0.18)' : 'rgba(255,230,190,0.1)';
      g.fillRect(0, (i * n) / 6, n, n / 6);
      g.fillStyle = 'rgba(60,40,20,0.5)';
      g.fillRect(0, (i * n) / 6, n, 2);
    }
    speckle(g, n, 700, 60, 120, 0.35);
    g.strokeStyle = '#5b4026';
    g.lineWidth = n / 14;
    g.strokeRect(n / 28, n / 28, n - n / 14, n - n / 14);
    g.beginPath();
    g.moveTo(n / 14, n / 14);
    g.lineTo(n - n / 14, n - n / 14);
    g.stroke();
  },
  low: (g, n) => {
    g.fillStyle = '#b9b5ad';
    g.fillRect(0, 0, n, n);
    speckle(g, n, 1800, 140, 210);
    g.fillStyle = 'rgba(255,181,71,0.85)';
    for (let i = -n; i < n * 2; i += n / 4) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + n / 8, 0);
      g.lineTo(i + n / 8 - n / 6, n / 6);
      g.lineTo(i - n / 6, n / 6);
      g.fill();
    }
    g.fillStyle = 'rgba(20,20,20,0.85)';
    g.fillRect(0, n / 6, n, 3);
  },
  lamp: (g, n) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, n, n);
  },
  trim: (g, n) => {
    g.fillStyle = '#e9e5df';
    g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < n; i += n / 8) g.fillRect(0, i, n, 2);
  },
};

const GROUP: Record<MatTag, string> = { floor: 'floor', wall: 'wall', crate: 'crate', stall: 'crate', metal: 'metal', roof: 'metal', low: 'low', trim: 'trim', lamp: 'lamp' };
const TILE: Record<string, number> = { floor: 0.25, wall: 0.25, crate: 0.9, metal: 0.5, low: 0.5, trim: 1, lamp: 1 };

function matColor(mat: MatTag, s: Solid, theme: MapTheme, out: THREE.Color): THREE.Color {
  switch (mat) {
    case 'floor': return out.setHex(theme.floor);
    case 'crate': return out.setHex(0xc8a070);
    case 'stall': return out.setHex(0x9a6a48);
    case 'metal': return out.setHex(0x6e7a88);
    case 'low': return out.setHex(0xa8a49c);
    case 'trim': return out.setHex(theme.accent);
    case 'roof': return out.setHex(0x4a525c);
    case 'lamp': return out.setHex(0xfff0d0);
    case 'wall': {
      const cx = (s.minX + s.maxX) / 2;
      return out.setHex(cx < -12 ? theme.wallA : cx > 12 ? theme.wallB : 0x9a958e);
    }
  }
}

const aoHit = { t: 0, nx: 0, ny: 0, nz: 0, solid: null as Solid | null };
const AO_R = 1.8;

/**
 * Baked ambient occlusion for one vertex, computed once at map build: short hemisphere rays
 * darken creases (floor/wall corners, around boxes), and an upward ray darkens anything under
 * a roof or overhang so interiors read as enclosed.
 */
function bakeAO(map: CompiledMap, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const w = map.world;
  const ox = x + nx * 0.03;
  const oy = y + ny * 0.03;
  const oz = z + nz * 0.03;
  // tangent basis
  let tx = 0, ty = 1, tz = 0;
  if (ny !== 0) {
    tx = 1;
    ty = 0;
  }
  const bx = ny * tz - nz * ty;
  const by = nz * tx - nx * tz;
  const bz = nx * ty - ny * tx;
  let occ = 0;
  const dirs: Array<[number, number, number]> = [
    [nx, ny, nz],
    [nx * 0.6 + tx * 0.8, ny * 0.6 + ty * 0.8, nz * 0.6 + tz * 0.8],
    [nx * 0.6 - tx * 0.8, ny * 0.6 - ty * 0.8, nz * 0.6 - tz * 0.8],
    [nx * 0.6 + bx * 0.8, ny * 0.6 + by * 0.8, nz * 0.6 + bz * 0.8],
    [nx * 0.6 - bx * 0.8, ny * 0.6 - by * 0.8, nz * 0.6 - bz * 0.8],
  ];
  for (const d of dirs) {
    if (w.raycast(ox, oy, oz, d[0], d[1], d[2], AO_R, aoHit, false)) occ += 1 - aoHit.t / AO_R;
  }
  let ao = 1 - (occ / dirs.length) * 0.85;
  if (ny >= 0 && w.raycast(ox, oy + 0.05, oz, 0, 1, 0, 16, aoHit, false)) ao *= 0.62;
  return Math.max(0.18, ao);
}

export interface MapMeshes {
  group: THREE.Group;
  dispose(): void;
}

/** One merged, vertex-coloured, textured mesh per surface family (~6 draw calls for the map). */
export function buildMapMesh(map: CompiledMap, theme: MapTheme): MapMeshes {
  const buckets = new Map<string, { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }>();
  const c = new THREE.Color();
  for (const s of map.solids) {
    const key = GROUP[s.mat];
    let B = buckets.get(key);
    if (!B) {
      B = { pos: [], nor: [], uv: [], col: [], idx: [] };
      buckets.set(key, B);
    }
    const tile = TILE[key];
    matColor(s.mat, s, theme, c);
    const jitter = 0.9 + ((s.id * 2654435761) % 1000) / 1000 * 0.16;
    const r = c.r * jitter;
    const g = c.g * jitter;
    const b = c.b * jitter;
    const x0 = s.minX, y0 = s.minY, z0 = s.minZ, x1 = s.maxX, y1 = s.maxY, z1 = s.maxZ;
    const faces: Array<[number, number, number, number[][]]> = [
      [0, 1, 0, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
      [1, 0, 0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [-1, 0, 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [0, 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [0, 0, -1, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    for (const [nx, ny, nz, q] of faces) {
      if (s.mat === 'floor' && ny === 0) continue;
      const shade = ny === 1 ? 1 : nx !== 0 ? 0.86 : 0.8;
      // Subdivide large faces (~2 m) so the baked AO has enough vertices to show.
      const ax = q[1][0] - q[0][0], ay = q[1][1] - q[0][1], az = q[1][2] - q[0][2];
      const bx = q[3][0] - q[0][0], by = q[3][1] - q[0][1], bz = q[3][2] - q[0][2];
      const lu = Math.hypot(ax, ay, az);
      const lv = Math.hypot(bx, by, bz);
      const lamp = key === 'lamp';
      const nu = lamp ? 1 : Math.min(28, Math.max(1, Math.ceil(lu / 2)));
      const nv = lamp ? 1 : Math.min(28, Math.max(1, Math.ceil(lv / 2)));
      const base = B.pos.length / 3;
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const fu = i / nu;
          const fv = j / nv;
          const vx = q[0][0] + ax * fu + bx * fv;
          const vy = q[0][1] + ay * fu + by * fv;
          const vz = q[0][2] + az * fu + bz * fv;
          B.pos.push(vx, vy, vz);
          B.nor.push(nx, ny, nz);
          let u: number;
          let w: number;
          if (key === 'crate') {
            u = ny !== 0 ? (vx - x0) / Math.max(0.5, x1 - x0) : nx !== 0 ? (vz - z0) / Math.max(0.5, z1 - z0) : (vx - x0) / Math.max(0.5, x1 - x0);
            w = ny !== 0 ? (vz - z0) / Math.max(0.5, z1 - z0) : (vy - y0) / Math.max(0.5, y1 - y0);
            u *= Math.max(1, Math.round((ny !== 0 || nz !== 0 ? x1 - x0 : z1 - z0) / 2));
          } else {
            u = (ny !== 0 ? vx : nx !== 0 ? vz : vx) * tile;
            w = (ny !== 0 ? vz : vy) * tile;
          }
          B.uv.push(u, w);
          const ao = lamp ? 1 : bakeAO(map, vx, vy, vz, nx, ny, nz);
          B.col.push(r * shade * ao, g * shade * ao, b * shade * ao);
        }
      }
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const k = base + j * (nu + 1) + i;
          B.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
        }
      }
    }
  }
  const group = new THREE.Group();
  const owned: Array<{ dispose(): void }> = [];
  for (const [key, B] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    geo.setIndex(B.idx);
    geo.computeBoundingSphere();
    const tex = canvasTexture(256, PAINTERS[key]);
    const mat = key === 'lamp' ? new THREE.MeshBasicMaterial({ color: 0xfff2d6, toneMapped: false }) : new THREE.MeshStandardMaterial({
      vertexColors: true, map: tex, side: THREE.DoubleSide,
      roughness: key === 'metal' ? 0.45 : key === 'trim' ? 0.4 : 0.9,
      metalness: key === 'metal' ? 0.55 : 0.02,
      emissive: key === 'trim' ? theme.accent : 0x000000, emissiveIntensity: key === 'trim' ? 0.35 : 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = key !== 'floor' && key !== 'lamp';
    mesh.receiveShadow = true;
    group.add(mesh);
    owned.push(geo, tex, mat);
  }
  return { group, dispose: () => owned.forEach((o) => o.dispose()) };
}

/** Gradient sky dome with a sun disc (no textures). */
export function buildSky(theme: MapTheme): THREE.Mesh {
  const geo = new THREE.SphereGeometry(400, 24, 12);
  const s = theme.sun;
  const l = Math.hypot(s[0], s[1], s[2]);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(theme.skyTop) },
      bottom: { value: new THREE.Color(theme.skyBottom) },
      sunDir: { value: new THREE.Vector3(s[0] / l, s[1] / l, s[2] / l) },
      sunCol: { value: new THREE.Color(theme.sunColor) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y*1.4+0.15,0.0,1.0); vec3 c = mix(bottom, top, pow(h,0.8));
      float sd = max(dot(normalize(vDir), sunDir),0.0); c += sunCol * (pow(sd, 900.0)*3.0 + pow(sd, 12.0)*0.25);
      gl_FragColor = vec4(c,1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** Animated translucent spawn-barrier material. */
export function barrierMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(color) } },
    vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
    fragmentShader: `uniform float time; uniform vec3 color; varying vec3 vP;
      void main(){ float s = sin((vP.y*6.0 + vP.x*1.5 + vP.z*1.5) - time*3.0)*0.5+0.5; float g = fract(vP.y*1.5 - time*0.4);
      float a = 0.12 + 0.22*s + smoothstep(0.92,1.0,g)*0.4; gl_FragColor = vec4(color*1.4, a); }`,
  });
}

/** Floor label (site letters) as a canvas-textured plane. */
export function floorLabel(text: string, color: string, size: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = color;
  g.font = 'bold 76px Oswald, Arial Narrow, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

import * as THREE from 'three';
import type { MapTheme, MatTag } from '../config/maps/types';
import type { CompiledMap } from '../sim/MapCompile';
import type { Solid } from '../sim/Collision';

/** Procedural tiling texture (concrete speckle + panel seams), shared by the whole map. */
function makeSurfaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    const v = 150 + Math.floor(Math.random() * 90);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(60,60,60,0.55)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 126);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1;
  g.strokeRect(4, 4, 120, 120);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function matColor(mat: MatTag, s: Solid, theme: MapTheme, out: THREE.Color): THREE.Color {
  switch (mat) {
    case 'floor': return out.setHex(theme.floor);
    case 'crate': return out.setHex(0x9a7448);
    case 'metal': return out.setHex(0x4a5562);
    case 'low': return out.setHex(0x8b8780);
    case 'stall': return out.setHex(0x7d5a3c);
    case 'trim': return out.setHex(theme.accent);
    case 'roof': return out.setHex(0x3a4048);
    case 'wall': {
      const cx = (s.minX + s.maxX) / 2;
      return out.setHex(cx < -12 ? theme.wallA : cx > 12 ? theme.wallB : 0x8a8580);
    }
  }
}

/** Builds one merged, vertex-coloured mesh for all static map solids (1 draw call). */
export function buildMapMesh(map: CompiledMap, theme: MapTheme): { mesh: THREE.Mesh; texture: THREE.Texture; material: THREE.Material } {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const tile = 0.25;
  for (const s of map.solids) {
    matColor(s.mat, s, theme, c);
    const jitter = 0.92 + ((s.id * 2654435761) % 1000) / 1000 * 0.12;
    const r = c.r * jitter;
    const g = c.g * jitter;
    const b = c.b * jitter;
    const x0 = s.minX, y0 = s.minY, z0 = s.minZ, x1 = s.maxX, y1 = s.maxY, z1 = s.maxZ;
    // faces: [normal, 4 corners]; skip bottom face
    const faces: Array<[number, number, number, number[][]]> = [
      [0, 1, 0, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
      [1, 0, 0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [-1, 0, 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [0, 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [0, 0, -1, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    for (const [nx, ny, nz, q] of faces) {
      if (s.mat === 'floor' && ny === 0) continue;
      const base = pos.length / 3;
      const shade = ny === 1 ? 1 : nx !== 0 ? 0.86 : 0.78;
      for (const v of q) {
        pos.push(v[0], v[1], v[2]);
        nor.push(nx, ny, nz);
        const u = ny !== 0 ? v[0] : nx !== 0 ? v[2] : v[0];
        const w = ny !== 0 ? v[2] : v[1];
        uv.push(u * tile, w * tile);
        // subtle ambient occlusion toward the floor
        const ao = ny === 0 ? 0.72 + 0.28 * Math.min(1, v[1] / 2.5) : 1;
        col.push(r * shade * ao, g * shade * ao, b * shade * ao);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const texture = makeSurfaceTexture();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: texture, roughness: 0.88, metalness: 0.05, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, texture, material };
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

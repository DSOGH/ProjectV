import * as THREE from 'three';
import { WEAPONS } from '../../config/weapons';
import { AssetCache, buildActorModel, buildGun, poseActor } from '../../view/Models';

/** Main-menu backdrop: an operator on a hex pad, slow camera drift, floating shards (< 30 draw calls). */
export class LobbyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  private raf = 0;
  private cache = new AssetCache();
  private ring: THREE.Mesh;
  private shards: THREE.Mesh[] = [];
  private op: ReturnType<typeof buildActorModel>;
  private disposables: Array<{ dispose(): void }> = [];
  private onResize = () => this.resize();
  private aspect = 1;

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x0b1420, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'lobby-canvas';
    host.appendChild(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(0x0b1420, 14, 40);
    this.scene.add(new THREE.HemisphereLight(0xb8c8e0, 0x16202c, 1.6));
    const key = new THREE.DirectionalLight(0xffc2a8, 3.2);
    key.position.set(4, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x2ec4b6, 3.5);
    rim.position.set(-5, 3, -5);
    this.scene.add(rim);
    const fill = new THREE.PointLight(0xff5a4e, 8, 9);
    fill.position.set(-2, 1, 2.5);
    this.scene.add(fill);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => {
      this.disposables.push(g, m);
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };
    const floor = mk(new THREE.CylinderGeometry(16, 16, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0x141d28, roughness: 0.85, flatShading: true }));
    floor.position.y = -0.2;
    const pad = mk(new THREE.CylinderGeometry(1.6, 1.75, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0x2a3644, roughness: 0.5, metalness: 0.4, flatShading: true }));
    pad.position.y = 0.11;
    this.ring = mk(new THREE.TorusGeometry(1.75, 0.025, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff5a4e }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.23;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2b3846, roughness: 0.7, flatShading: true });
    const stripMat = new THREE.MeshBasicMaterial({ color: 0x2ec4b6 });
    const pillarGeo = new THREE.BoxGeometry(0.7, 1, 0.7);
    const stripGeo = new THREE.BoxGeometry(0.72, 0.05, 0.72);
    this.disposables.push(pillarMat, pillarGeo, stripMat, stripGeo);
    for (let i = 0; i < 7; i++) {
      const a = -0.6 + (i / 6) * Math.PI * 1.3 + Math.PI;
      const h = 2.5 + ((i * 7) % 4) * 1.2;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.scale.y = h;
      p.position.set(Math.cos(a) * 8, h / 2, Math.sin(a) * 8);
      this.scene.add(p);
      const st = new THREE.Mesh(stripGeo, stripMat);
      st.position.set(p.position.x, h * 0.7, p.position.z);
      this.scene.add(st);
    }
    const shardGeo = new THREE.TetrahedronGeometry(0.16, 0);
    const shardMat = new THREE.MeshStandardMaterial({ color: 0xffb547, emissive: 0x7a3a10, flatShading: true });
    this.disposables.push(shardGeo, shardMat);
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(shardGeo, shardMat);
      this.scene.add(s);
      this.shards.push(s);
    }
    // The operator
    this.op = buildActorModel(this.cache, 'atk');
    this.op.root.position.set(0, 0.22, 0);
    this.op.root.rotation.y = Math.PI * 0.82;
    this.op.root.traverse((o) => {
      o.castShadow = true;
    });
    const gun = buildGun(WEAPONS.ironclad, this.cache);
    gun.root.scale.setScalar(1.15);
    this.op.gunSlot.add(gun.root);
    this.scene.add(this.op.root);
    window.addEventListener('resize', this.onResize);
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  frame(t: number): void {
    // Keep the operator on the right third of the screen.
    // Look at a point to the left of the operator so they stand in the right half of the frame.
    const off = this.aspect > 1.2 ? 1.25 : 0;
    const a = Math.sin(t * 0.07) * 0.3;
    const d = 5.4;
    this.camera.position.set(Math.sin(a) * d, 1.55 + Math.sin(t * 0.21) * 0.08, Math.cos(a) * d);
    this.camera.lookAt(-off * Math.cos(a), 1.05, off * Math.sin(a));
    poseActor(this.op, { phase: 0, speed: 0, crouch: 0, pitch: -0.05 + Math.sin(t * 0.8) * 0.03, fire: 0, airborne: false });
    this.op.chest.rotation.y = Math.sin(t * 0.5) * 0.06;
    this.ring.rotation.z = t * 0.2;
    this.shards.forEach((s, i) => {
      const b = t * 0.35 + (i / this.shards.length) * Math.PI * 2;
      s.position.set(Math.cos(b) * 2.3, 1.2 + Math.sin(t * 0.9 + i) * 0.5, Math.sin(b) * 2.3);
      s.rotation.set(t + i, t * 0.7, 0);
    });
    this.renderer.render(this.scene, this.camera);
  }

  start(): void {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    for (const d of this.disposables) d.dispose();
    this.cache.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

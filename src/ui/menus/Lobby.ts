import * as THREE from 'three';

/** Slow-orbiting low-poly lobby scene for the main menu (< 30 draw calls). */
export class LobbyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  private raf = 0;
  private core: THREE.Mesh;
  private ring: THREE.Mesh;
  private shards: THREE.Mesh[] = [];
  private disposables: Array<{ dispose(): void }> = [];
  private onResize = () => this.resize();

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x0b1420, 1);
    this.renderer.domElement.className = 'lobby-canvas';
    host.appendChild(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(0x0b1420, 18, 60);
    this.scene.add(new THREE.HemisphereLight(0x9fb4d0, 0x0b1420, 1.1));
    const key = new THREE.DirectionalLight(0xff8a70, 2.2);
    key.position.set(6, 10, 4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x2ec4b6, 1.6);
    rim.position.set(-8, 4, -6);
    this.scene.add(rim);
    const mk = <T extends THREE.BufferGeometry>(g: T, m: THREE.Material) => {
      this.disposables.push(g, m);
      const mesh = new THREE.Mesh(g, m);
      this.scene.add(mesh);
      return mesh;
    };
    const floor = mk(new THREE.CylinderGeometry(9, 10, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.9, flatShading: true }));
    floor.position.y = -0.3;
    const pad = mk(new THREE.CylinderGeometry(3, 3.2, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x2a3644, roughness: 0.6, flatShading: true }));
    pad.position.y = 0.15;
    this.ring = mk(new THREE.TorusGeometry(2.4, 0.05, 6, 48), new THREE.MeshBasicMaterial({ color: 0xff5a4e }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.35;
    this.core = mk(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshStandardMaterial({ color: 0xffb547, emissive: 0x7a3a10, roughness: 0.3, metalness: 0.4, flatShading: true }));
    this.core.position.y = 2.4;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3a4656, roughness: 0.8, flatShading: true });
    this.disposables.push(pillarMat);
    const pillarGeo = new THREE.BoxGeometry(0.8, 1, 0.8);
    this.disposables.push(pillarGeo);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const h = 2 + (i % 3) * 1.6;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.scale.y = h;
      p.position.set(Math.cos(a) * 7, h / 2, Math.sin(a) * 7);
      this.scene.add(p);
    }
    const shardGeo = new THREE.TetrahedronGeometry(0.35, 0);
    const shardMat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, emissive: 0x0c4a44, flatShading: true });
    this.disposables.push(shardGeo, shardMat);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(shardGeo, shardMat);
      this.scene.add(s);
      this.shards.push(s);
    }
    window.addEventListener('resize', this.onResize);
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const t = now / 1000;
      this.camera.position.set(Math.cos(t * 0.08) * 13, 4.5 + Math.sin(t * 0.2) * 0.6, Math.sin(t * 0.08) * 13);
      this.camera.lookAt(0, 2, 0);
      this.core.rotation.y = t * 0.6;
      this.core.position.y = 2.4 + Math.sin(t * 1.3) * 0.2;
      this.ring.scale.setScalar(1 + Math.sin(t * 2) * 0.03);
      this.shards.forEach((s, i) => {
        const a = t * 0.4 + (i / this.shards.length) * Math.PI * 2;
        s.position.set(Math.cos(a) * 3.4, 2.4 + Math.sin(t + i) * 0.6, Math.sin(a) * 3.4);
        s.rotation.set(t + i, t * 0.7, 0);
      });
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

import * as THREE from 'three';
import { MOVE } from '../config/movement';
import { WEAPONS, type WeaponId } from '../config/weapons';
import type { MapDef } from '../config/maps/types';
import { audio } from '../audio/AudioEngine';
import { InputState, attachDesktop } from '../input/Input';
import { Match, type BuyItem, type MatchEvent } from '../sim/Match';
import type { Actor } from '../sim/Actor';
import { calloutAt } from '../sim/MapCompile';
import { spreadParts, type SpreadParts } from '../sim/Spread';
import { landingFactor } from '../sim/Movement';
import { DEG } from '../sim/math';
import { hudStore, initialHud, type DamageIndicator, type DeathRecap, type HudState, type KillFeedEntry, type ReportRow, type ScoreRow, type ZoneHits } from '../state/app';
import type { HitTally } from '../sim/Actor';
import { settingsStore, isTouchMode } from '../state/settings';
import { AssetCache, buildActorModel, buildArms, buildGun, poseActor, type ActorModel, type ArmsRig, type GunRig } from '../view/Models';
import { aimAngles } from '../sim/Weapons';
import { barrierMaterial, buildMapMesh, buildSky, floorLabel } from '../view/MapView';
import { Minimap } from '../view/Minimap';

const CORAL = 0xff5a4e;
const TEAL = 0x2ec4b6;
const STEP = 1 / 60;
/** Half-size (m) of the sun's shadow box around the viewer. */
const SHADOW_HALF = 26;

export interface GameOptions {
  map: MapDef;
}

interface ActorView {
  model: ActorModel;
  side: 'atk' | 'def';
  gunId: WeaponId | null;
  gun: GunRig | null;
  phase: number;
  deathT: number;
  /** Per-actor copy of the shared body material so a hit flash only tints this operator. */
  mat: THREE.MeshStandardMaterial | null;
  hitT: number;
}

const zoneHits = (t: HitTally | undefined): ZoneHits => ({ h: t?.head ?? 0, b: t?.body ?? 0, l: t?.leg ?? 0 });
const DMG_DIR_LIFE = 1.4;
const SPECTATE_KILLER_TIME = 3;

interface Fx {
  obj: THREE.Object3D;
  t: number;
  life: number;
  kind: 'tracer' | 'flash' | 'puff';
}

function radialTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.4, outer);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Owns the match simulation, rendering, input, audio and HUD sync for one match. */
export class Game {
  readonly match: Match;
  readonly input = new InputState();
  readonly minimap: Minimap;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private vmScene = new THREE.Scene();
  private vmCamera: THREE.PerspectiveCamera;
  private cache = new AssetCache();
  private sun: THREE.DirectionalLight;
  private shadowSize = 2048;
  private actorViews: ActorView[] = [];
  private vmRoot = new THREE.Group();
  private vmGun: GunRig | null = null;
  private vmGunId: WeaponId | null = null;
  private arms: ArmsRig;
  private vmFlash: THREE.Sprite;
  private flashLight: THREE.PointLight | null = null;
  private fx: Fx[] = [];
  private tracerPool: THREE.Mesh[] = [];
  private puffPool: THREE.Sprite[] = [];
  private decals: THREE.InstancedMesh;
  private decalIdx = 0;
  private dummy = new THREE.Object3D();
  private chargeMesh: THREE.Group;
  private chargeLight: THREE.Mesh;
  private detSphere: THREE.Mesh;
  private detShell: THREE.Mesh;
  private detT = -1;
  private barrierMeshes: Array<{ mesh: THREE.Mesh; idx: number }> = [];
  private barrierMats: THREE.ShaderMaterial[] = [];
  private doorMeshes: THREE.Mesh[] = [];
  private disposables: Array<{ dispose(): void }> = [];
  private raf = 0;
  private last = 0;
  private acc = 0;
  private hudT = 0;
  private mmT = 0;
  private fpsAcc = 0;
  private fpsN = 0;
  private fps = 0;
  private shake = 0;
  private bob = 0;
  private equipAnim = 1;
  private kick = 0;
  private meleeAnim = 0;
  private hitMarker = 0;
  private hitHead = false;
  private dmgSrc: Array<{ attacker: number; x: number; z: number; t: number; key: number }> = [];
  private killBanner: HudState['killBanner'] = null;
  private killBannerT = 0;
  private deathInfo: { killer: number; weapon: WeaponId | 'detonation'; headshot: boolean; wallbang: boolean } | null = null;
  private specIdx = 0;
  private specManual = false;
  private prevDeadFire = false;
  private readonly partsTmp: SpreadParts = { base: 0, move: 0, fire: 0, air: 0, mult: 1 };
  private flash = 0;
  private feed: KillFeedEntry[] = [];
  private feedId = 0;
  private banner: HudState['banner'] = null;
  private bannerT = 0;
  private bannerKey = 0;
  private buyOpen = false;
  private scoreOpen = false;
  paused = false;
  private matchOver: HudState['matchOver'] = null;
  private removeDesktop: () => void;
  private onResize = () => this.resize();
  private onVisibility = () => {
    if (document.hidden) this.last = performance.now();
  };
  private centerMsg = '';
  private centerT = 0;
  private lastBeepT = 0;
  private playerYaw = 0;
  private playerPitch = 0;
  private touch: boolean;
  private aimTmp = { yaw: 0, pitch: 0 };
  private adsBlend = 0;
  private manual = false;

  constructor(readonly container: HTMLElement, opts: GameOptions) {
    const s = settingsStore.get();
    this.touch = isTouchMode();
    this.match = new Match({
      map: opts.map, mode: s.mode, difficulty: s.difficulty, infiniteCredits: s.infiniteCredits, infiniteAmmo: s.infiniteAmmo,
      playerName: s.playerName || 'You', withPlayer: true, seed: (Math.random() * 1e9) | 0, playerStartsAttack: Math.random() < 0.5,
    });
    const theme = opts.map.theme;
    const mobile = this.touch;
    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2) * s.renderScale);
    this.renderer.shadowMap.enabled = s.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 600);
    this.camera.rotation.order = 'YXZ';
    this.vmCamera = new THREE.PerspectiveCamera(68, 1, 0.01, 10);
    // Light distance fog tinted like the sky's horizon.
    this.scene.fog = new THREE.Fog(new THREE.Color(theme.skyBottom).lerp(new THREE.Color(theme.fog), 0.5), 45, 190);

    // Lighting rig: warm low sun (tight, texel-snapped shadow box that follows the viewer),
    // sky/ground hemisphere fill, a cool bounce from the opposite side, small ambient floor.
    this.scene.add(new THREE.HemisphereLight(0xc4d6ff, 0x7a6048, 1.8));
    this.scene.add(new THREE.AmbientLight(0xfff4ea, 0.3));
    const sd = theme.sun;
    const cool = new THREE.DirectionalLight(0x8fb4ff, 0.55);
    cool.position.set(-sd[0] * 50, 30, -sd[2] * 50);
    this.scene.add(cool);
    this.sun = new THREE.DirectionalLight(theme.sunColor, 3.4);
    this.sun.position.set(sd[0] * 60, sd[1] * 60, sd[2] * 60);
    this.sun.castShadow = s.shadows;
    this.shadowSize = mobile ? 1024 : 2048;
    this.sun.shadow.mapSize.set(this.shadowSize, this.shadowSize);
    const sc = this.sun.shadow.camera;
    sc.left = -SHADOW_HALF;
    sc.right = SHADOW_HALF;
    sc.top = SHADOW_HALF;
    sc.bottom = -SHADOW_HALF;
    sc.near = 5;
    sc.far = 130;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    // Practical lights inside the hall and tunnel (desktop only; mobile keeps the emissive strips).
    if (!mobile) {
      for (const pl of [[28, 3.3, -14], [28, 3.3, -2], [-4, 3.0, -38]] as const) {
        const l = new THREE.PointLight(0xffd6a0, 30, 18, 1.5);
        l.position.set(pl[0], pl[1], pl[2]);
        this.scene.add(l);
      }
    }

    // The viewmodel has its own studio rig so hands and guns always read well.
    this.vmScene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.6));
    const vmKey = new THREE.DirectionalLight(0xfff0dc, 2.4);
    vmKey.position.set(1.2, 2, 1.5);
    const vmRim = new THREE.DirectionalLight(0x7fb8ff, 1.6);
    vmRim.position.set(-1.5, 0.6, -1);
    const vmFill = new THREE.AmbientLight(0xffffff, 0.35);
    this.vmScene.add(vmKey, vmRim, vmFill);

    // Map
    const mapMesh = buildMapMesh(this.match.map, theme);
    this.scene.add(mapMesh.group);
    this.disposables.push(mapMesh);
    const sky = buildSky(theme);
    this.scene.add(sky);
    this.disposables.push(sky.geometry, sky.material as THREE.Material);
    for (const site of opts.map.sites) {
      const l = floorLabel(site.id, '#FFB547', 4);
      l.position.set(site.plant[0][0], site.plant[0][1] + 0.02, site.plant[0][2]);
      this.scene.add(l);
      this.disposables.push(l.geometry, l.material as THREE.Material, (l.material as THREE.MeshBasicMaterial).map);
    }
    // Barriers
    this.match.map.barriers.forEach((b, idx) => {
      const mat = barrierMaterial(b.tag === 'atk' ? CORAL : TEAL);
      this.barrierMats.push(mat);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ), mat);
      mesh.position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
      this.scene.add(mesh);
      this.barrierMeshes.push({ mesh, idx });
      this.disposables.push(mesh.geometry, mat);
    });
    // Doors + switches
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x59626e, roughness: 0.5, metalness: 0.6, emissive: 0x331a00, emissiveIntensity: 0.4 });
    this.disposables.push(doorMat);
    for (const d of this.match.doors.list) {
      const s0 = d.solid;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s0.maxX - s0.minX, s0.maxY - s0.minY, s0.maxZ - s0.minZ), doorMat);
      mesh.position.set((s0.minX + s0.maxX) / 2, (s0.minY + s0.maxY) / 2, (s0.minZ + s0.maxZ) / 2);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.doorMeshes.push(mesh);
      this.disposables.push(mesh.geometry);
      for (const sw of d.def.switches) {
        const m = new THREE.Mesh(this.cache.box(0.3, 0.4, 0.12), this.cache.std(0xffb547, 0.4, 0.2, 0x7a4a00));
        m.position.set(sw[0], sw[1], sw[2]);
        this.scene.add(m);
      }
    }

    // Props (instanced barrels: one draw call)
    const props = this.match.map.props;
    if (props.length) {
      const bGeo = new THREE.CylinderGeometry(0.3, 0.3, 1.05, 14);
      bGeo.translate(0, 0.525, 0);
      const bMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.6 });
      const inst = new THREE.InstancedMesh(bGeo, bMat, props.length);
      const col = new THREE.Color();
      const palette = [0x3d6e8c, 0xb5523b, 0x5d6b3a, 0xd9a441];
      props.forEach((pr, i) => {
        this.dummy.position.set((pr.minX + pr.maxX) / 2, pr.minY, (pr.minZ + pr.maxZ) / 2);
        this.dummy.rotation.set(0, i * 1.7, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        inst.setMatrixAt(i, this.dummy.matrix);
        inst.setColorAt(i, col.setHex(palette[(i >> 1) % palette.length]));
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      this.scene.add(inst);
      this.disposables.push(bGeo, bMat);
    }

    // Actors
    for (const a of this.match.actors) {
      const side = this.match.sideOf(a.team);
      const model = buildActorModel(this.cache, side);
      model.root.visible = a !== this.match.player;
      this.scene.add(model.root);
      const view: ActorView = { model, side, gunId: null, gun: null, phase: Math.random() * 6, deathT: 0, mat: null, hitT: 0 };
      this.attachFlashMaterial(view);
      this.actorViews.push(view);
    }

    // Viewmodel: gloved hands holding the weapon
    this.vmScene.add(this.vmRoot);
    this.arms = buildArms(this.cache);
    this.vmRoot.add(this.arms.root);
    const flashTex = radialTexture('rgba(255,250,220,1)', 'rgba(255,170,60,0.8)');
    const flashMat = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.vmFlash = new THREE.Sprite(flashMat);
    this.vmFlash.scale.set(0.16, 0.16, 0.16);
    this.vmFlash.visible = false;
    this.vmScene.add(this.vmFlash);
    this.disposables.push(flashTex, flashMat);
    if (!mobile) {
      this.flashLight = new THREE.PointLight(0xffb060, 0, 9);
      this.scene.add(this.flashLight);
    }

    // Effects pools
    const tracerGeo = new THREE.BoxGeometry(0.018, 0.018, 1);
    tracerGeo.translate(0, 0, -0.5);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.tracerPool.push(m);
    }
    this.disposables.push(tracerGeo, tracerMat);
    const puffTex = radialTexture('rgba(255,255,255,0.9)', 'rgba(200,200,200,0.4)');
    this.disposables.push(puffTex);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.puffPool.push(sp);
      this.disposables.push(mat);
    }
    const decalGeo = new THREE.PlaneGeometry(0.11, 0.11);
    const decalMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.decals = new THREE.InstancedMesh(decalGeo, decalMat, 64);
    this.dummy.position.set(0, -100, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < 64; i++) this.decals.setMatrixAt(i, this.dummy.matrix);
    this.decals.frustumCulled = false;
    this.scene.add(this.decals);
    this.disposables.push(decalGeo, decalMat);

    // Charge
    this.chargeMesh = new THREE.Group();
    const core = new THREE.Mesh(this.cache.cyl(0.18, 0.32, 8), this.cache.std(0x2b2f36, 0.4, 0.7));
    core.position.y = 0.16;
    this.chargeLight = new THREE.Mesh(this.cache.cyl(0.1, 0.08, 8), new THREE.MeshBasicMaterial({ color: 0xffb547 }));
    this.chargeLight.position.y = 0.36;
    this.disposables.push(this.chargeLight.material as THREE.Material);
    this.chargeMesh.add(core, this.chargeLight);
    this.chargeMesh.visible = false;
    this.scene.add(this.chargeMesh);
    // Detonation sphere (fresnel rim) + additive shell
    const detGeo = new THREE.SphereGeometry(1, 32, 16);
    const detMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { fade: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float fade; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(vN,vV)),2.5); vec3 c = mix(vec3(0.02,0.02,0.05), vec3(1.0,0.45,0.25), f); gl_FragColor = vec4(c, (0.75+f*0.25)*fade); }`,
    });
    this.detSphere = new THREE.Mesh(detGeo, detMat);
    this.detShell = new THREE.Mesh(detGeo, new THREE.MeshBasicMaterial({ color: 0xff7a40, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
    this.detSphere.visible = this.detShell.visible = false;
    this.scene.add(this.detSphere, this.detShell);
    this.disposables.push(detGeo, detMat, this.detShell.material as THREE.Material);

    this.minimap = new Minimap(this.match);

    this.removeDesktop = attachDesktop(this.renderer.domElement, this.input, {
      wantsLock: () => !this.touch && !this.buyOpen && !this.matchOver,
      onUnlock: () => {
        if (!this.buyOpen && !this.matchOver && !this.touch) this.setPaused(true);
      },
    });
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
    hudStore.set(initialHud());
    const p = this.match.player as Actor;
    this.playerYaw = p.yaw;
    this.playerPitch = 0;
    if (/[?&]debug\b/.test(location.search)) (window as unknown as { __pvGame: Game }).__pvGame = this;
  }

  start(): void {
    if (this.manual) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.removeDesktop();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    audio.close();
    for (const d of this.disposables) d.dispose();
    for (const v of this.actorViews) v.mat?.dispose();
    this.cache.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ UI actions

  setPaused(p: boolean): void {
    this.paused = p;
    if (p) this.input.reset();
    this.pushHud(true);
  }

  setBuyOpen(open: boolean): void {
    if (open && !this.match.canBuy()) return;
    this.buyOpen = open;
    if (open && document.pointerLockElement) document.exitPointerLock();
    this.input.mouseFire = false;
    this.pushHud(true);
  }

  buy(item: BuyItem): void {
    const p = this.match.player as Actor;
    const ok = this.match.buy(p, item);
    audio.ui(ok ? 'buy' : 'deny');
    this.pushHud(true);
  }

  ready(): void {
    this.match.rsm.skipBuy();
  }

  get isTouch(): boolean {
    return this.touch;
  }

  // ------------------------------------------------------------ loop

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
  }

  private readInput(dt: number): void {
    const s = settingsStore.get();
    const inp = this.input;
    const p = this.match.player as Actor;
    if (inp.escape && this.buyOpen) this.setBuyOpen(false);
    if (inp.toggleBuy) this.setBuyOpen(!this.buyOpen);
    this.scoreOpen = inp.scoreHeld || inp.touchScore;
    const zoomMul = p.ads ? (p.weapon.def.category === 'sniper' ? 1 / (p.weapon.def.alt?.zoom?.[p.zoom - 1] ?? 2.5) : s.adsMult / p.weapon.def.adsZoom) : 1;
    // Desktop: ~0.126 deg per mouse count at 1.0. Touch: ~0.26 deg per CSS px, 1:1, no acceleration.
    let sens = (this.touch ? 0.0045 * s.touchSens : 0.0022) * zoomMul;
    if (this.touch && s.aimAssist && (inp.lookDX || inp.lookDY)) sens *= this.assistFactor(p);
    this.playerYaw -= inp.lookDX * sens * s.sensX;
    this.playerPitch -= inp.lookDY * sens * s.sensY;
    this.playerPitch = Math.max(-1.45, Math.min(1.45, this.playerPitch));
    const k = inp.keys;
    const blocked = this.buyOpen || this.paused;
    const a = p.input;
    a.yaw = this.playerYaw;
    a.pitch = this.playerPitch;
    a.moveF = blocked ? 0 : (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) - inp.joyY;
    a.moveR = blocked ? 0 : (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + inp.joyX;
    const joyMag = Math.hypot(inp.joyX, inp.joyY);
    a.walk = k.has('ShiftLeft') || k.has('ShiftRight') || (joyMag > 0.05 && !inp.joyRun);
    a.crouch = k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyC') || inp.touchCrouch;
    a.fire = !blocked && (inp.mouseFire || inp.touchFire);
    a.alt = !blocked && (inp.mouseAlt || inp.touchAds);
    a.use = !blocked && (k.has('KeyF') || k.has('Digit4') || inp.touchUse);
    if (!blocked) {
      if (inp.jump) a.jump = true;
      if (inp.reload) a.reload = true;
      if (inp.slot) a.slot = inp.slot;
      if (inp.interact) a.interact = true;
    }
    const deadFire = !p.alive && (inp.mouseFire || inp.touchFire);
    if (deadFire && !this.prevDeadFire && !blocked) this.nextSpectate();
    this.prevDeadFire = deadFire;
    inp.clearEdges();
    void dt;
  }

  /** Touch-only aim assist: look slows down while the crosshair is over/near a visible enemy. */
  private assistFactor(p: Actor): number {
    const m = this.match;
    const aim = aimAngles(p, this.playerYaw, this.playerPitch, this.aimTmp);
    const fx = -Math.sin(aim.yaw) * Math.cos(aim.pitch);
    const fy = Math.sin(aim.pitch);
    const fz = -Math.cos(aim.yaw) * Math.cos(aim.pitch);
    let best = 1;
    for (const e of m.actors) {
      if (!e.alive || e.team === p.team || !m.visibleTo[p.team].has(e.id)) continue;
      for (const hy of [e.height - 0.16, e.height * 0.62]) {
        const dx = e.body.x - p.body.x;
        const dy = e.body.y + hy - p.eyeY;
        const dz = e.body.z - p.body.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 0.5) continue;
        const ang = Math.acos(Math.min(1, (dx * fx + dy * fy + dz * fz) / d));
        const radius = Math.atan2(0.45, d) + 0.025;
        if (ang < radius) best = Math.min(best, 0.45 + 0.55 * (ang / radius));
      }
    }
    return best;
  }

  /** Debug/screenshot hook: stop the RAF loop and advance the game by hand. */
  setManual(on: boolean): void {
    this.manual = on;
    cancelAnimationFrame(this.raf);
    if (!on) this.start();
  }

  advance(seconds: number, frames = 1): void {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i++) {
      this.readInput(STEP);
      this.match.step(STEP);
      this.processEvents(this.match.drainEvents());
      this.updateView(STEP, 1);
    }
    for (let i = 0; i < frames; i++) {
      this.updateView(STEP, 1);
      this.render();
    }
    this.pushHud(true);
    this.minimap.draw(this.playerYaw);
  }

  /** Point the player's view (debug). */
  look(yaw: number, pitch: number): void {
    this.playerYaw = yaw;
    this.playerPitch = pitch;
  }

  private frame(now: number): void {
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsN / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    this.readInput(dt);
    if (!this.paused && !this.matchOver) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 6) {
        this.match.step(STEP);
        this.acc -= STEP;
        n++;
        this.processEvents(this.match.drainEvents());
        const p = this.match.player as Actor;
        // The sim may move the view (respawn); keep our accumulated look angles in sync.
        if (Math.abs(p.yaw - this.playerYaw) > 1e-6 && this.match.rsm.phase === 'BUY' && this.match.rsm.timer > this.match.rsm.t.buy - 0.05) {
          this.playerYaw = p.yaw;
          this.playerPitch = 0;
        }
      }
      if (this.acc > STEP) this.acc = 0;
    }
    if (this.buyOpen && !this.match.canBuy()) this.setBuyOpen(false);
    const alpha = this.acc / STEP;
    this.updateView(dt, alpha);
    this.render();
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 1 / 15;
      this.pushHud(false);
    }
    this.mmT -= dt;
    if (this.mmT <= 0) {
      this.mmT = 0.1;
      this.minimap.draw(this.playerYaw);
    }
  }

  // ------------------------------------------------------------ events

  private pos(id: number): [number, number, number] {
    const b = this.match.actors[id].body;
    return [b.x, b.y + 1.4, b.z];
  }

  private processEvents(evs: MatchEvent[]): void {
    const m = this.match;
    const p = m.player as Actor;
    for (const e of evs) {
      switch (e.type) {
        case 'shot': {
          const mine = e.actor === p.id;
          audio.gunshot(WEAPONS[e.weapon].audio, mine ? null : [e.ox, e.oy, e.oz]);
          if (e.tracer) this.spawnTracer(e, mine);
          if (mine) {
            this.kick = 1;
            this.vmFlash.visible = true;
            this.vmFlash.material.rotation = Math.random() * 6;
            this.fxFlash();
          } else this.botFlash(e.actor);
          break;
        }
        case 'impact':
          this.addDecal(e.x, e.y, e.z, e.nx, e.ny, e.nz);
          this.puff(e.x + e.nx * 0.05, e.y + e.ny * 0.05, e.z + e.nz * 0.05, 0xb8b0a4, 0.25);
          if (Math.random() < 0.3) audio.impact([e.x, e.y, e.z]);
          break;
        case 'hit':
          this.puff(e.x, e.y, e.z, 0xff4040, 0.35);
          if (e.attacker === p.id) {
            this.hitMarker = performance.now();
            this.hitHead = e.zone === 'head';
            audio.hit(e.zone === 'head', e.killed);
          }
          if (e.victim !== p.id) this.actorViews[e.victim].hitT = 1;
          if (e.victim === p.id) {
            audio.hurt();
            const a = m.actors[e.attacker];
            const prev = this.dmgSrc.findIndex((d) => d.attacker === a.id);
            if (prev >= 0) this.dmgSrc.splice(prev, 1);
            this.dmgSrc.push({ attacker: a.id, x: a.body.x, z: a.body.z, t: performance.now(), key: performance.now() + a.id });
            if (this.dmgSrc.length > 4) this.dmgSrc.shift();
            this.shake = Math.max(this.shake, 0.15);
          }
          break;
        case 'kill': {
          const killer = e.killer >= 0 ? m.actors[e.killer] : null;
          const victim = m.actors[e.victim];
          const weaponName = e.weapon === 'detonation' ? 'Detonation' : WEAPONS[e.weapon].name;
          this.feed = [{ id: this.feedId++, killer: killer?.name ?? 'Core', victim: victim.name, killerTeam: killer?.team ?? -1, victimTeam: victim.team, weapon: weaponName, weaponId: e.weapon, headshot: e.headshot, wallbang: e.wallbang }, ...this.feed].slice(0, 5);
          if (e.killer === p.id && victim.team !== p.team) {
            const count = Math.max(1, Math.min(5, e.killerRoundKills));
            audio.kill(count, e.headshot);
            this.killBanner = { count, headshot: e.headshot, victim: victim.name, key: performance.now() };
            this.killBannerT = 1.9;
          }
          if (e.victim === p.id) {
            this.deathInfo = { killer: e.killer, weapon: e.weapon, headshot: e.headshot, wallbang: e.wallbang };
            this.specManual = false;
            this.specIdx = 0;
            this.dmgSrc.length = 0;
          }
          this.actorViews[e.victim].deathT = 0.001;
          break;
        }
        case 'melee':
          if (e.actor === p.id) this.meleeAnim = 1;
          audio.gunshot('melee', e.actor === p.id ? null : this.pos(e.actor));
          break;
        case 'footstep':
          if (e.actor === p.id) audio.footstep(null, e.surface === 'metal');
          else audio.footstep([e.x, e.y, e.z], e.surface === 'metal', MOVE.footstepRange);
          break;
        case 'land':
          if (e.actor === p.id) audio.footstep(null, false);
          break;
        case 'equip':
          if (e.actor === p.id) {
            this.equipAnim = 0;
            audio.equip();
          }
          break;
        case 'reload':
          if (e.actor === p.id) audio.reload(e.empty);
          break;
        case 'dryfire':
          if (e.actor === p.id) audio.dry();
          break;
        case 'zoom':
          if (e.actor === p.id) audio.ui('click');
          break;
        case 'plantStart':
        case 'defuseStart':
          audio.beep(e.type === 'plantStart' ? 660 : 520, this.pos(e.actor), 0.1, 0.3);
          break;
        case 'plantStage':
          audio.beep(e.stage === 1 ? 740 : 880, this.pos(e.actor), 0.12, 0.4);
          break;
        case 'planted':
          audio.beep(1040, [e.x, e.y, e.z], 0.4, 0.6);
          this.center('CORE PLANTED');
          break;
        case 'defuseCheckpoint':
          audio.beep(990, this.pos(e.actor), 0.15, 0.4);
          if (e.actor === p.id) this.center('HALF DEFUSED');
          break;
        case 'defused':
          audio.ui('round');
          break;
        case 'chargeBeep': {
          const cp = m.charge.planted;
          if (cp) audio.beep(e.remaining < 5 ? 1500 : 1200, [cp.x, cp.y + 0.3, cp.z], 0.07, 0.5);
          this.lastBeepT = performance.now();
          break;
        }
        case 'detonate':
          audio.explosion([e.x, e.y, e.z]);
          this.detT = 0;
          this.detSphere.position.set(e.x, e.y, e.z);
          this.detShell.position.set(e.x, e.y, e.z);
          this.shake = 1;
          this.flash = 1;
          break;
        case 'chargeDropped':
          if (p.team === m.rsm.attackers) this.center('CORE DROPPED');
          break;
        case 'chargePickup':
          if (e.actor === p.id) this.center('YOU PICKED UP THE CORE');
          break;
        case 'door':
          audio.door([e.x, e.y, e.z]);
          break;
        case 'buy':
          break;
        case 'barriers':
          if (!e.up) {
            audio.ui('round');
            this.setBuyOpen(false);
          }
          break;
        case 'round':
          if (e.ev.type === 'roundStart') {
            this.feed = [];
            this.banner = null;
            this.deathInfo = null;
            this.killBanner = null;
            this.dmgSrc.length = 0;
            this.specManual = false;
            this.center(e.ev.overtime ? 'OVERTIME' : `ROUND ${e.ev.round}`);
            this.recolorTeams();
          } else if (e.ev.type === 'halftime') this.center('SWITCHING SIDES');
          else if (e.ev.type === 'matchEnd') {
            const won = e.ev.winner === p.team;
            const sc = m.rsm.score;
            this.matchOver = { won, score: `${sc[p.team]} – ${sc[p.team === 0 ? 1 : 0]}` };
            audio.ui(won ? 'win' : 'lose');
            if (document.pointerLockElement) document.exitPointerLock();
          }
          break;
        case 'roundEnd':
          this.banner = { title: e.won ? 'ROUND WON' : 'ROUND LOST', sub: e.banners, won: e.won, key: ++this.bannerKey };
          this.bannerT = 5;
          audio.ui(e.won ? 'win' : 'lose');
          break;
      }
    }
  }

  private center(msg: string): void {
    this.centerMsg = msg;
    this.centerT = 2.2;
  }

  /** Gives one operator its own clone of the shared body material (for the hit flash). */
  private attachFlashMaterial(v: ActorView): void {
    v.mat?.dispose();
    const shared = this.cache.vc;
    const mat = shared.clone();
    v.mat = mat;
    v.hitT = 0;
    v.model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material === shared) mesh.material = mat;
    });
  }

  /** While dead: next living teammate (click / tap). */
  nextSpectate(): void {
    const p = this.match.player as Actor;
    if (p.alive) return;
    this.specManual = true;
    this.specIdx++;
    audio.ui('click');
  }

  /** Sides swap at halftime: rebuild operators in the other colourway. */
  private recolorTeams(): void {
    const m = this.match;
    for (const a of m.actors) {
      const v = this.actorViews[a.id];
      const side = m.sideOf(a.team);
      if (v.side === side) continue;
      this.scene.remove(v.model.root);
      v.model = buildActorModel(this.cache, side);
      v.model.root.visible = a !== m.player;
      v.side = side;
      v.gunId = null;
      v.gun = null;
      this.attachFlashMaterial(v);
      this.scene.add(v.model.root);
    }
  }

  private spawnTracer(e: Extract<MatchEvent, { type: 'shot' }>, mine: boolean): void {
    const t = this.tracerPool.find((m) => !m.visible);
    if (!t) return;
    let ox = e.ox;
    let oy = e.oy;
    let oz = e.oz;
    if (mine) {
      // Start near the viewmodel muzzle (right / below the eye).
      const yaw = this.playerYaw;
      const hand = settingsStore.get().leftHanded ? -1 : 1;
      ox += Math.cos(yaw) * 0.18 * hand - Math.sin(yaw) * 0.5;
      oz += -Math.sin(yaw) * 0.18 * hand - Math.cos(yaw) * 0.5;
      oy -= 0.14;
    }
    const len = Math.hypot(e.ex - ox, e.ey - oy, e.ez - oz);
    if (len < 1.5) return;
    t.position.set(ox, oy, oz);
    t.lookAt(e.ex, e.ey, e.ez);
    t.rotateY(Math.PI);
    t.scale.set(1, 1, len);
    t.visible = true;
    this.fx.push({ obj: t, t: 0, life: 0.07, kind: 'tracer' });
  }

  private puff(x: number, y: number, z: number, color: number, size: number): void {
    const sp = this.puffPool.find((s) => !s.visible);
    if (!sp) return;
    sp.position.set(x, y, z);
    sp.scale.set(size, size, size);
    (sp.material as THREE.SpriteMaterial).color.setHex(color);
    sp.material.opacity = 0.9;
    sp.visible = true;
    this.fx.push({ obj: sp, t: 0, life: 0.35, kind: 'puff' });
  }

  private botFlash(id: number): void {
    const v = this.actorViews[id];
    if (!v.gun) return;
    v.gun.muzzle.updateMatrixWorld(true);
    const p = new THREE.Vector3().setFromMatrixPosition(v.gun.muzzle.matrixWorld);
    this.puff(p.x, p.y, p.z, 0xffc070, 0.35);
  }

  private fxFlash(): void {
    if (this.flashLight) {
      this.flashLight.intensity = 6;
      this.flashLight.position.copy(this.camera.position);
    }
  }

  private addDecal(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    const d = this.dummy;
    d.position.set(x + nx * 0.01, y + ny * 0.01, z + nz * 0.01);
    d.lookAt(x + nx, y + ny, z + nz);
    d.rotateZ(Math.random() * 6);
    const s = 0.7 + Math.random() * 0.6;
    d.scale.set(s, s, s);
    d.updateMatrix();
    this.decals.setMatrixAt(this.decalIdx, d.matrix);
    this.decals.instanceMatrix.needsUpdate = true;
    this.decalIdx = (this.decalIdx + 1) % 64;
  }

  // ------------------------------------------------------------ view

  /** Camera target: yourself, then your killer for a few seconds, then living teammates (cycle with fire / tap). */
  private spectateTarget(): Actor {
    const m = this.match;
    const p = m.player as Actor;
    if (p.alive) return p;
    const killer = p.killedBy >= 0 ? m.actors[p.killedBy] : null;
    if (!this.specManual && killer && killer.alive && killer.team !== p.team && m.time - p.deathTime < SPECTATE_KILLER_TIME) return killer;
    let n = 0;
    for (const a of m.actors) if (a.team === p.team && a.alive) n++;
    if (n === 0) return killer && killer.alive ? killer : p;
    let i = this.specIdx % n;
    for (const a of m.actors) {
      if (a.team !== p.team || !a.alive) continue;
      if (i-- === 0) return a;
    }
    return p;
  }

  private updateView(dt: number, alpha: number): void {
    const m = this.match;
    const p = m.player as Actor;
    const tnow = performance.now() / 1000;
    const watched = this.spectateTarget();
    // Actors
    for (const a of m.actors) {
      const v = this.actorViews[a.id];
      const r = v.model.root;
      if (a === p) continue;
      if (v.mat) {
        // Hit flash: a short warm emissive pulse on the operator that was hit.
        const k = v.hitT > 0 ? v.hitT * v.hitT : 0;
        v.mat.emissive.setRGB(1.6 * k, 0.45 * k, 0.35 * k);
        if (v.hitT > 0) v.hitT = Math.max(0, v.hitT - dt * 8);
      }
      if (a === watched) {
        // First-person spectating: never draw the body the camera sits in.
        r.visible = false;
        continue;
      }
      if (!a.alive && v.deathT === 0) {
        r.visible = false;
        continue;
      }
      r.visible = true;
      const x = a.prevX + (a.body.x - a.prevX) * alpha;
      const y = a.prevY + (a.body.y - a.prevY) * alpha;
      const z = a.prevZ + (a.body.z - a.prevZ) * alpha;
      r.position.set(x, y, z);
      r.rotation.set(0, a.yaw, 0);
      if (!a.alive) {
        v.deathT += dt;
        const k = Math.min(1, v.deathT * 2.6);
        r.rotation.x = k * k * (Math.PI / 2) * 0.96;
        r.position.y = y + 0.12 * k;
        poseActor(v.model, { phase: 0, speed: 0, crouch: Math.min(1, v.deathT * 4) * 0.5, pitch: -0.6 * k, fire: 0, airborne: false });
        if (v.deathT > 3.5) {
          v.deathT = 0;
          r.visible = false;
        }
        continue;
      }
      v.deathT = 0;
      r.rotation.x = 0;
      const sp = a.hSpeed;
      v.phase += dt * (3 + sp * 1.55) * (sp > 0.3 ? 1 : 0);
      poseActor(v.model, { phase: v.phase, speed: sp, crouch: a.crouchT, pitch: a.pitch, fire: Math.max(0, 1 - (m.time - a.lastShot) * 12), airborne: !a.body.onGround });
      const wid = a.weapon.def.id;
      if (v.gunId !== wid) {
        if (v.gun) v.model.gunSlot.remove(v.gun.root);
        v.gun = buildGun(a.weapon.def, this.cache);
        v.gun.root.scale.set(1.15, 1.15, 1.15);
        v.model.gunSlot.add(v.gun.root);
        v.gunId = wid;
      }
    }
    // Charge
    const ch = m.charge;
    const cpos = ch.planted ?? ch.dropped;
    this.chargeMesh.visible = !!cpos;
    if (cpos) {
      this.chargeMesh.position.set(cpos.x, cpos.y, cpos.z);
      const blink = performance.now() - this.lastBeepT < 90;
      (this.chargeLight.material as THREE.MeshBasicMaterial).color.setHex(ch.planted ? (blink ? 0xff3b30 : 0x661410) : 0xffb547);
    }
    // Doors / barriers
    m.doors.list.forEach((d, i) => {
      const mesh = this.doorMeshes[i];
      const s0 = d.solid;
      mesh.visible = d.anim > 0.02;
      mesh.position.y = (s0.minY + s0.maxY) / 2 + (1 - d.anim) * 4.6;
    });
    for (const b of this.barrierMeshes) b.mesh.visible = m.map.barriers[b.idx].enabled;
    for (const mat of this.barrierMats) mat.uniforms.time.value = tnow;
    // Detonation
    if (this.detT >= 0) {
      this.detT += dt;
      const k = Math.min(1, this.detT / 0.9);
      const r = 0.5 + (14 - 0.5) * (1 - Math.pow(1 - k, 3));
      this.detSphere.visible = this.detShell.visible = true;
      this.detSphere.scale.set(r, r, r);
      this.detShell.scale.set(r * 1.12, r * 1.12, r * 1.12);
      const fade = this.detT < 1.4 ? 1 : Math.max(0, 1 - (this.detT - 1.4) / 1.2);
      (this.detSphere.material as THREE.ShaderMaterial).uniforms.fade.value = fade;
      (this.detShell.material as THREE.MeshBasicMaterial).opacity = 0.35 * fade;
      if (fade <= 0) {
        this.detT = -1;
        this.detSphere.visible = this.detShell.visible = false;
      }
    }
    // Effects
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) {
        f.obj.visible = false;
        this.fx.splice(i, 1);
        continue;
      }
      if (f.kind === 'puff') {
        const s = f.obj.scale.x * (1 + dt * 2.5);
        f.obj.scale.set(s, s, s);
        ((f.obj as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.9 * (1 - k);
      }
    }
    if (this.flashLight) this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 120);
    this.kick = Math.max(0, this.kick - dt * 12);
    if (this.kick < 0.6) this.vmFlash.visible = false;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.flash = Math.max(0, this.flash - dt * 1.2);
    this.meleeAnim = Math.max(0, this.meleeAnim - dt * 3);
    this.equipAnim = Math.min(1, this.equipAnim + dt / Math.max(0.2, p.weapon.def.equipTime));
    if (this.killBannerT > 0) {
      this.killBannerT -= dt;
      if (this.killBannerT <= 0) this.killBanner = null;
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.banner = null;
    }
    if (this.centerT > 0) {
      this.centerT -= dt;
      if (this.centerT <= 0) this.centerMsg = '';
    }

    // Camera
    const viewer = this.spectateTarget();
    const vx = viewer.prevX + (viewer.body.x - viewer.prevX) * alpha;
    const vy = viewer.prevY + (viewer.body.y - viewer.prevY) * alpha + viewer.eyeHeight;
    const vz = viewer.prevZ + (viewer.body.z - viewer.prevZ) * alpha;
    const own = viewer === p;
    const def = viewer.weapon.def;
    // The camera shows the full recoil offset: the crosshair is exactly where the next bullet goes.
    const aim = aimAngles(viewer, 0, 0, this.aimTmp);
    const kickP = aim.pitch;
    const kickY = aim.yaw;
    const sh = this.shake * 0.05;
    this.camera.position.set(vx + (Math.random() - 0.5) * sh, vy + (Math.random() - 0.5) * sh, vz);
    const yaw = own ? this.playerYaw : viewer.yaw;
    const pitch = own ? this.playerPitch : viewer.pitch;
    this.camera.rotation.set(pitch + kickP, yaw + kickY, 0);
    let fov = 72;
    if (own && p.ads) {
      const z = def.category === 'sniper' ? def.alt?.zoom?.[p.zoom - 1] ?? 2.5 : def.adsZoom;
      fov = (2 * Math.atan(Math.tan((72 * DEG) / 2) / z)) / DEG;
    }
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 18);
      this.camera.updateProjectionMatrix();
    }
    audio.setListener(vx, vy, vz, yaw);
    // Shadow camera follows the viewer.
    // Snap the shadow box to its texel grid so shadows don't shimmer while moving.
    const sdir = this.match.opts.map.theme.sun;
    const texel = (SHADOW_HALF * 2) / this.shadowSize;
    const fx = Math.round((vx - sdir[0] * 6) / texel) * texel;
    const fz = Math.round((vz - sdir[2] * 6) / texel) * texel;
    this.sun.position.set(fx + sdir[0] * 60, sdir[1] * 60, fz + sdir[2] * 60);
    this.sun.target.position.set(fx, 0, fz);

    // Viewmodel
    const wid = viewer.weapon.def.id;
    if (this.vmGunId !== wid) {
      if (this.vmGun) this.vmRoot.remove(this.vmGun.root);
      this.vmGun = buildGun(viewer.weapon.def, this.cache);
      this.vmRoot.add(this.vmGun.root);
      this.vmGunId = wid;
    }
    const gun = this.vmGun as GunRig;
    const hand = settingsStore.get().leftHanded ? -1 : 1;
    const sp = viewer.hSpeed;
    this.bob += dt * (2 + sp * 1.6);
    const bobAmt = viewer.body.onGround ? Math.min(1, sp / 5) : 0.2;
    const scoped = own && p.ads && def.category === 'sniper';
    this.adsBlend += ((own && p.ads ? 1 : 0) - this.adsBlend) * Math.min(1, dt * 14);
    const adsK = this.adsBlend;
    const e = this.equipAnim;
    const eq = 1 - (1 - e) * (1 - e) * (1 - e);
    const handgun = def.category === 'sidearm';
    const sightY = handgun ? 0.05 : def.id === 'longbow' || def.id === 'warden' ? 0.095 : 0.075;
    let px = (handgun ? 0.16 : 0.17) * (1 - adsK) * hand;
    let py = (handgun ? -0.17 : -0.175) * (1 - adsK) - sightY * adsK;
    let pz = (handgun ? -0.42 : -0.36) * (1 - adsK) + (handgun ? -0.34 : -0.28) * adsK + this.kick * 0.035;
    let rx = this.kick * 0.05 - (1 - eq) * 1.1;
    let ry = 0.04 * hand * (1 - adsK);
    let rz = 0;
    const idle = Math.sin(this.bob * 0.5) * 0.002;
    py += Math.sin(this.bob * 2) * 0.007 * bobAmt * (1 - adsK * 0.8) + idle - (1 - eq) * 0.2;
    ry += Math.sin(this.bob) * 0.012 * bobAmt;
    gun.mag.position.copy(gun.magHome);
    gun.mag.rotation.set(0, 0, 0);
    let lx = gun.support.x;
    let ly = gun.support.y;
    let lz = gun.support.z;
    if (viewer.wState === 'reload' && def.mag > 0) {
      const k = 1 - viewer.wTimer / Math.max(0.01, viewer.wDuration);
      const tilt = Math.sin(Math.min(1, k) * Math.PI);
      rz += tilt * 0.45 * hand;
      rx += tilt * 0.12;
      py -= tilt * 0.03;
      // mag out (0.12-0.4), new mag in (0.45-0.75), seat (0.75-0.85)
      let drop = 0;
      if (k < 0.12) drop = 0;
      else if (k < 0.4) drop = (k - 0.12) / 0.28;
      else if (k < 0.45) drop = 1;
      else if (k < 0.75) drop = 1 - (k - 0.45) / 0.3;
      const d = drop * drop;
      gun.mag.position.y = gun.magHome.y - d * 0.32;
      gun.mag.position.z = gun.magHome.z + d * 0.06;
      gun.mag.rotation.x = d * 0.5;
      if (k > 0.1 && k < 0.85) {
        // support hand travels with the magazine
        const t = Math.min(1, Math.min(k - 0.1, 0.85 - k) / 0.12);
        lx = lx + (gun.magHome.x - lx) * t;
        ly = ly + (gun.mag.position.y - 0.12 - ly) * t;
        lz = lz + (gun.mag.position.z + 0.02 - lz) * t;
      }
    }
    if (def.fireMode === 'melee') {
      const sw = Math.sin(this.meleeAnim * Math.PI);
      ry += sw * 1.1 * hand;
      rx -= sw * 0.3;
      px -= sw * 0.14 * hand;
      pz -= sw * 0.12;
    }
    this.vmRoot.position.set(px, py, pz);
    this.vmRoot.rotation.set(rx, ry, rz);
    this.vmRoot.scale.set(hand, 1, 1);
    this.vmRoot.visible = viewer.alive && !scoped;
    // right glove on the grip, left glove on the handguard (or cupping a pistol)
    this.arms.right.position.set(0, -0.045, 0.02);
    this.arms.right.rotation.set(0.25, 0, 0);
    this.arms.left.visible = def.fireMode !== 'melee';
    this.arms.left.position.set(lx, ly, lz);
    this.arms.left.rotation.set(handgun ? 0.35 : 0.05, handgun ? 0.25 : 0.35, handgun ? 0 : -0.5);
    if (this.vmGun && this.vmFlash.visible) {
      this.vmGun.muzzle.updateMatrixWorld(true);
      this.vmFlash.position.setFromMatrixPosition(this.vmGun.muzzle.matrixWorld);
    }
  }

  private render(): void {
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    r.clearDepth();
    r.render(this.vmScene, this.vmCamera);
  }

  // ------------------------------------------------------------ HUD

  private pushHud(force: boolean): void {
    void force;
    const m = this.match;
    const p = m.player as Actor;
    const viewer = this.spectateTarget();
    const w = viewer.weapon;
    const enemy = p.team === 0 ? 1 : 0;
    const side = m.sideOf(p.team);
    const rows: ScoreRow[] = m.actors.map((a) => ({
      id: a.id, name: a.name, team: a.team, alive: a.alive, k: a.stats.kills, d: a.stats.deaths, a: a.stats.assists,
      credits: a.team === p.team ? m.economy.get(a.id) : -1, weapon: (a.weapons.primary ?? a.weapons.secondary)?.def.name ?? '', shield: a.shield, isPlayer: a === p,
    }));
    const report: ReportRow[] = m.actors.filter((a) => a.team === enemy).map((e) => {
      const d = p.dealt.get(e.id);
      const t = p.taken.get(e.id);
      return {
        id: e.id, name: e.name, dealt: Math.round(d?.damage ?? 0), dealtHits: zoneHits(d), taken: Math.round(t?.damage ?? 0), takenHits: zoneHits(t),
        killed: !e.alive && e.killedBy === p.id, killedYou: !p.alive && p.killedBy === e.id,
      };
    });
    let death: DeathRecap | null = null;
    const di = this.deathInfo;
    if (!p.alive && di) {
      const k = di.killer >= 0 ? m.actors[di.killer] : null;
      const d = k ? p.dealt.get(k.id) : undefined;
      const t = k ? p.taken.get(k.id) : undefined;
      death = {
        killer: k ? k.name : 'Core detonation', killerTeam: k ? k.team : -1, weaponId: di.weapon,
        weapon: di.weapon === 'detonation' ? 'Detonation' : WEAPONS[di.weapon].name, headshot: di.headshot, wallbang: di.wallbang,
        killerHp: k && k.alive ? Math.ceil(k.health) : 0, killerShield: k && k.alive ? Math.ceil(k.shield) : 0,
        dealt: Math.round(d?.damage ?? 0), dealtHits: zoneHits(d), taken: Math.round(t?.damage ?? 0), takenHits: zoneHits(t),
      };
    }
    const nowMs = performance.now();
    const damageDirs: DamageIndicator[] = [];
    for (let i = this.dmgSrc.length - 1; i >= 0; i--) {
      const d = this.dmgSrc[i];
      const age = (nowMs - d.t) / 1000 / DMG_DIR_LIFE;
      if (age >= 1 || !p.alive) {
        this.dmgSrc.splice(i, 1);
        continue;
      }
      // Live attacker position if they are still visible to us, otherwise where the shot came from.
      const a = m.actors[d.attacker];
      const sx = a.alive ? a.body.x : d.x;
      const sz = a.alive ? a.body.z : d.z;
      damageDirs.push({ angle: Math.atan2(-(sx - p.body.x), -(sz - p.body.z)) - this.playerYaw, age, key: d.key });
    }
    let progress = 0;
    let progressLabel = '';
    if (m.charge.planting === p.id) {
      progress = m.chargeSim.plantProgress / m.chargeSim.t.plant;
      progressLabel = 'PLANTING';
    } else if (m.charge.defuser === p.id) {
      progress = m.chargeSim.defuseProgress / m.chargeSim.t.defuse;
      progressLabel = 'DEFUSING';
    }
    const phase = m.rsm.phase;
    const sw = m.doors.switchNear(p.body.x, p.eyeY - 0.3, p.body.z);
    const sp = spreadParts(w.def, { hSpeed: viewer.hSpeed, runSpeed: MOVE.run, airborne: !viewer.body.onGround, crouching: viewer.crouchT > 0.5, ads: viewer.ads, spray: viewer.spray, landing: landingFactor(viewer) }, this.partsTmp);
    const moveSpread = (sp.move + sp.air) * sp.mult;
    const fireSpread = (sp.base + sp.fire) * sp.mult;
    const spread = moveSpread + fireSpread;
    const killer = !p.alive && p.killedBy >= 0 ? m.actors[p.killedBy] : null;
    const st: HudState = {
      health: Math.max(0, Math.round(viewer.health)), shield: Math.round(viewer.shield), ammo: w.ammo, reserve: w.reserve,
      weaponName: w.def.name, weaponId: w.def.id, slot: viewer.slot, hasPrimary: !!p.weapons.primary,
      credits: m.economy.get(p.id), phase, timer: phase === 'PLANTED' ? m.chargeSim.timer : m.clock, round: m.rsm.round,
      scoreUs: m.rsm.score[p.team], scoreThem: m.rsm.score[enemy], side, aliveUs: m.aliveCount(p.team), aliveThem: m.aliveCount(enemy),
      callout: calloutAt(m.opts.map, viewer.body.x, viewer.body.y, viewer.body.z), hasCharge: p.hasCharge,
      canPlant: m.canPlant(p), canDefuse: m.canDefuse(p), canSwitch: !!sw && m.doors.canUse(sw), progress, progressLabel,
      planted: phase === 'PLANTED', chargeTimer: m.chargeSim.timer, alive: p.alive, spectating: p.alive ? '' : viewer === p ? '' : viewer.name,
      spectatingRole: p.alive || viewer === p ? '' : viewer === killer ? 'killer' : 'team',
      reloading: viewer.wState === 'reload' ? 1 - viewer.wTimer / Math.max(0.01, viewer.wDuration) : 0,
      ads: viewer === p && p.ads, fov: this.camera.fov, zoom: viewer === p && w.def.category === 'sniper' ? p.zoom : 0, spread, moveSpread, fireSpread,
      buyOpen: this.buyOpen, scoreOpen: this.scoreOpen, paused: this.paused, banner: this.banner, feed: this.feed, rows, report,
      hitMarker: this.hitMarker, hitHead: this.hitHead, damageDirs, killBanner: this.killBanner, death, fps: this.fps, matchOver: this.matchOver, flash: this.flash, centerMsg: this.centerMsg,
    };
    hudStore.set(st);
  }
}

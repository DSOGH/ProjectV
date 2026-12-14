import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '../config/weapons';
import { AssetCache, buildGun } from './Models';

const icons = new Map<WeaponId, string>();

/**
 * Side-view weapon silhouettes rendered once from the real 3D models with a temporary
 * offscreen renderer (disposed right after), returned as data URLs for the buy menu.
 */
export function weaponIcons(): Map<WeaponId, string> {
  if (icons.size) return icons;
  let renderer: THREE.WebGLRenderer | null = null;
  const cache = new AssetCache();
  try {
    const W = 240;
    const H = 96;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const flat = new THREE.MeshBasicMaterial({ color: 0xefebe4 });
    scene.overrideMaterial = flat;
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
    cam.position.set(3, 0, 0);
    cam.lookAt(0, 0, 0);
    const box = new THREE.Box3();
    const c = new THREE.Vector3();
    const sz = new THREE.Vector3();
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const rig = buildGun(WEAPONS[id], cache);
      scene.add(rig.root);
      rig.root.updateMatrixWorld(true);
      box.setFromObject(rig.root);
      box.getCenter(c);
      box.getSize(sz);
      const half = Math.max(sz.z / 2 / (W / H), sz.y / 2) * 1.08;
      cam.left = -half * (W / H);
      cam.right = half * (W / H);
      cam.top = half;
      cam.bottom = -half;
      cam.position.set(c.x + 3, c.y, c.z);
      cam.lookAt(c.x, c.y, c.z);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      icons.set(id, renderer.domElement.toDataURL('image/png'));
      scene.remove(rig.root);
    }
    flat.dispose();
  } catch {
    icons.clear(); // WebGL unavailable: the buy menu falls back to text only.
  } finally {
    cache.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
  return icons;
}

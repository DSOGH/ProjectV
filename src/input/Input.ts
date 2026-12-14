import type { WeaponSlot } from '../sim/Actor';

/**
 * Unified input state written by desktop (keyboard + pointer-locked mouse) and touch controls,
 * consumed once per frame by the Game.
 */
export class InputState {
  readonly keys = new Set<string>();
  lookDX = 0;
  lookDY = 0;
  mouseFire = false;
  mouseAlt = false;
  // touch
  joyX = 0;
  joyY = 0;
  joyRun = false;
  touchFire = false;
  touchAds = false;
  touchCrouch = false;
  touchUse = false;
  // edges
  jump = false;
  reload = false;
  interact = false;
  slot: WeaponSlot | null = null;
  toggleBuy = false;
  scoreHeld = false;
  touchScore = false;
  escape = false;

  clearEdges(): void {
    this.jump = false;
    this.reload = false;
    this.interact = false;
    this.slot = null;
    this.toggleBuy = false;
    this.escape = false;
    this.lookDX = 0;
    this.lookDY = 0;
  }

  reset(): void {
    this.keys.clear();
    this.mouseFire = this.mouseAlt = false;
    this.joyX = this.joyY = 0;
    this.touchFire = this.touchAds = this.touchCrouch = this.touchUse = false;
    this.scoreHeld = this.touchScore = false;
    this.clearEdges();
  }
}

const GAME_KEYS = new Set(['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyE', 'KeyB', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4']);

/** Desktop keyboard + mouse with pointer lock. Returns a disposer. */
export function attachDesktop(canvas: HTMLElement, s: InputState, opts: { wantsLock: () => boolean; onUnlock: () => void }): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    s.keys.add(e.code);
    switch (e.code) {
      case 'Space': s.jump = true; break;
      case 'KeyR': s.reload = true; break;
      case 'KeyE': s.interact = true; break;
      case 'Digit1': s.slot = 'primary'; break;
      case 'Digit2': s.slot = 'secondary'; break;
      case 'Digit3': s.slot = 'melee'; break;
      case 'KeyB': s.toggleBuy = true; break;
      case 'Tab': s.scoreHeld = true; break;
      case 'Escape': s.escape = true; break;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    s.keys.delete(e.code);
    if (e.code === 'Tab') s.scoreHeld = false;
  };
  const onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== canvas) return;
    // Some browsers emit a bogus huge delta right after locking; drop those spikes.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    s.lookDX += e.movementX;
    s.lookDY += e.movementY;
  };
  const onMouseDown = (e: MouseEvent) => {
    if (document.pointerLockElement !== canvas) {
      if (opts.wantsLock()) {
        try {
          // Raw (unaccelerated) mouse input where supported; fall back to the default lock.
          const req = canvas.requestPointerLock as unknown as (o?: { unadjustedMovement?: boolean }) => unknown;
          const r = req.call(canvas, { unadjustedMovement: true });
          if (r && typeof (r as Promise<void>).catch === 'function') {
            (r as Promise<void>).catch(() => {
              const r2 = canvas.requestPointerLock() as unknown;
              if (r2 && typeof (r2 as Promise<void>).catch === 'function') (r2 as Promise<void>).catch(() => undefined);
            });
          }
        } catch {
          /* pointer lock unavailable */
        }
      }
      return;
    }
    if (e.button === 0) s.mouseFire = true;
    if (e.button === 2) s.mouseAlt = true;
  };
  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) s.mouseFire = false;
    if (e.button === 2) s.mouseAlt = false;
  };
  const onLockChange = () => {
    if (document.pointerLockElement !== canvas) {
      s.mouseFire = false;
      s.mouseAlt = false;
      s.keys.clear();
      opts.onUnlock();
    }
  };
  const onContext = (e: Event) => e.preventDefault();
  const onBlur = () => s.reset();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  document.addEventListener('pointerlockchange', onLockChange);
  canvas.addEventListener('contextmenu', onContext);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    document.removeEventListener('pointerlockchange', onLockChange);
    canvas.removeEventListener('contextmenu', onContext);
    window.removeEventListener('blur', onBlur);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
}

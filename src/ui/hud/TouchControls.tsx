import { useRef, useState } from 'react';
import type { Game } from '../../engine/Game';
import type { HudState } from '../../state/app';
import { settingsStore } from '../../state/settings';
import { useStore } from '../../state/store';
import type { WeaponSlot } from '../../sim/Actor';

interface Joy {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

/** Floating joystick (left), drag-to-look (right) and a claw-friendly button cluster. */
export function TouchControls({ game, h }: { game: Game; h: HudState }) {
  const scale = useStore(settingsStore, (s) => s.buttonScale);
  const left = useStore(settingsStore, (s) => s.leftHanded);
  const inp = game.input;
  const [joy, setJoy] = useState<Joy | null>(null);
  const look = useRef(new Map<number, { x: number; y: number }>());
  const R = 60;

  const lookDown = (e: PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookMove = (e: PointerEvent) => {
    const l = look.current.get(e.pointerId);
    if (!l) return;
    inp.lookDX += (e.clientX - l.x) * 1.6;
    inp.lookDY += (e.clientY - l.y) * 1.6;
    l.x = e.clientX;
    l.y = e.clientY;
  };
  const lookUp = (e: PointerEvent) => {
    look.current.delete(e.pointerId);
  };

  const joyDown = (e: PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setJoy({ id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
  };
  const joyMove = (e: PointerEvent) => {
    if (!joy || joy.id !== e.pointerId) return;
    let dx = e.clientX - joy.ox;
    let dy = e.clientY - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    inp.joyX = dx / R;
    inp.joyY = dy / R;
    // Inner 60% = silent walk; outer ring = run.
    inp.joyRun = Math.min(d, R) / R > 0.6;
    setJoy({ ...joy, x: joy.ox + dx, y: joy.oy + dy });
  };
  const joyUp = (e: PointerEvent) => {
    if (!joy || joy.id !== e.pointerId) return;
    inp.joyX = inp.joyY = 0;
    setJoy(null);
  };

  const hold = (set: (v: boolean) => void) => ({
    onPointerDown: (e: PointerEvent) => { e.stopPropagation(); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); set(true); },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
  });
  const tap = (fn: () => void) => ({
    onPointerDown: (e: PointerEvent) => { e.stopPropagation(); fn(); },
  });
  // Fire button doubles as an aim pad while held.
  const fireLast = useRef<{ x: number; y: number } | null>(null);
  const fireProps = {
    onPointerDown: (e: PointerEvent) => {
      e.stopPropagation();
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      inp.touchFire = true;
      fireLast.current = { x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent) => {
      const l = fireLast.current;
      if (!l) return;
      inp.lookDX += (e.clientX - l.x) * 1.6;
      inp.lookDY += (e.clientY - l.y) * 1.6;
      l.x = e.clientX;
      l.y = e.clientY;
    },
    onPointerUp: () => { inp.touchFire = false; fireLast.current = null; },
    onPointerCancel: () => { inp.touchFire = false; fireLast.current = null; },
  };
  const slotBtn = (slot: WeaponSlot, label: string) => (
    <button className={`tb slot ${h.slot === slot ? 'on' : ''}`} {...tap(() => { inp.slot = slot; })}>{label}</button>
  );
  const crouchOn = inp.touchCrouch;
  return (
    <div className={`touch ${left ? 'lefty' : ''}`} style={{ ['--s' as string]: String(scale) }}>
      <div className="touch-left" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyUp} onPointerCancel={joyUp} />
      <div className="touch-right" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />
      {joy && (
        <div className="joy" style={{ left: joy.ox, top: joy.oy }}>
          <div className="joy-inner" />
          <div className="joy-knob" style={{ transform: `translate(${joy.x - joy.ox}px,${joy.y - joy.oy}px)` }} />
        </div>
      )}
      <div className="cluster">
        <button className="tb fire" {...fireProps}>FIRE</button>
        <button className="tb jump" {...tap(() => { inp.jump = true; })}>JUMP</button>
        <button className={`tb crouch ${crouchOn ? 'on' : ''}`} {...tap(() => { inp.touchCrouch = !inp.touchCrouch; })}>CROUCH</button>
        <button className="tb reload" {...tap(() => { inp.reload = true; })}>R</button>
        <button className={`tb ads ${inp.touchAds ? 'on' : ''}`} {...tap(() => { inp.touchAds = !inp.touchAds; })}>ADS</button>
        {(h.canPlant || h.canDefuse || h.progress > 0) && (
          <button className="tb use" {...hold((v) => { inp.touchUse = v; })}>{h.canDefuse || h.progressLabel === 'DEFUSING' ? 'DEFUSE' : 'PLANT'}</button>
        )}
        {h.canSwitch && <button className="tb door" {...tap(() => { inp.interact = true; })}>DOOR</button>}
      </div>
      <div className="wbar">
        {h.hasPrimary && slotBtn('primary', '1')}
        {slotBtn('secondary', '2')}
        {slotBtn('melee', '3')}
        {h.hasCharge && <button className="tb slot core" {...hold((v) => { inp.touchUse = v; })}>◆</button>}
      </div>
      <div className="tmenu">
        {h.phase === 'BUY' && <button className="tb small" {...tap(() => game.setBuyOpen(!h.buyOpen))}>BUY</button>}
        <button className="tb small" {...hold((v) => { inp.touchScore = v; })}>TAB</button>
        <button className="tb small" {...tap(() => game.setPaused(true))}>II</button>
      </div>
    </div>
  );
}

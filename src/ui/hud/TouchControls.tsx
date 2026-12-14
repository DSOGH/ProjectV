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

const I = {
  fire: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" strokeWidth="2" /></svg>,
  jump: <svg viewBox="0 0 24 24"><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>,
  crouch: <svg viewBox="0 0 24 24"><path d="M12 20l-7-8h4V5h6v7h4z" fill="currentColor" /></svg>,
  reload: <svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M20 3v6h-6z" fill="currentColor" /></svg>,
  ads: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="2" fill="currentColor" /></svg>,
  core: <svg viewBox="0 0 24 24"><path d="M12 2l8 10-8 10-8-10z" fill="currentColor" /></svg>,
  door: <svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M5 12h14" stroke="currentColor" strokeWidth="2" /></svg>,
};

/** Floating joystick (left), 1:1 drag-to-look (right) and a thumb-friendly button cluster. */
export function TouchControls({ game, h }: { game: Game; h: HudState }) {
  const scale = useStore(settingsStore, (s) => s.buttonScale);
  const left = useStore(settingsStore, (s) => s.leftHanded);
  const inp = game.input;
  const [joy, setJoy] = useState<Joy | null>(null);
  const look = useRef(new Map<number, { x: number; y: number }>());
  const R = 56;

  // Look: deltas are taken from the previous event of the same finger, so a new touch never jumps.
  const lookDown = (e: PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    look.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookMove = (e: PointerEvent) => {
    const l = look.current.get(e.pointerId);
    if (!l) return;
    inp.lookDX += e.clientX - l.x;
    inp.lookDY += e.clientY - l.y;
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
    // Follow the thumb when it drags past the rim so direction changes stay responsive.
    let ox = joy.ox;
    let oy = joy.oy;
    if (d > R) {
      ox += (dx / d) * (d - R);
      oy += (dy / d) * (d - R);
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    const m = Math.min(d, R) / R;
    const dead = 0.12;
    const k = m < dead ? 0 : (m - dead) / (1 - dead) / Math.max(m, 1e-6);
    inp.joyX = (dx / R) * k;
    inp.joyY = (dy / R) * k;
    // Inner zone = silent walk; outer ring = run.
    inp.joyRun = m > 0.7;
    setJoy({ id: joy.id, ox, oy, x: ox + dx, y: oy + dy });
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
  // Fire button doubles as an aim pad while held (same 1:1 deltas as the look area).
  const fireLast = useRef<{ id: number; x: number; y: number } | null>(null);
  const fireProps = {
    onPointerDown: (e: PointerEvent) => {
      e.stopPropagation();
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      inp.touchFire = true;
      fireLast.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent) => {
      const l = fireLast.current;
      if (!l || l.id !== e.pointerId) return;
      inp.lookDX += e.clientX - l.x;
      inp.lookDY += e.clientY - l.y;
      l.x = e.clientX;
      l.y = e.clientY;
    },
    onPointerUp: () => { inp.touchFire = false; fireLast.current = null; },
    onPointerCancel: () => { inp.touchFire = false; fireLast.current = null; },
  };
  const slotBtn = (slot: WeaponSlot, label: string) => (
    <button className={`tslot ${h.slot === slot ? 'on' : ''}`} {...tap(() => { inp.slot = slot; })}>
      <span>{label}</span>
      {h.slot === slot && h.weaponId !== 'blade' && <b className="num">{h.ammo}<small>/{h.reserve}</small></b>}
    </button>
  );
  return (
    <div className={`touch ${left ? 'lefty' : ''}`} style={{ ['--s' as string]: String(scale) }}>
      <div className="touch-left" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyUp} onPointerCancel={joyUp} />
      <div className="touch-right" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />
      {!joy && <div className="joy-ghost" />}
      {joy && (
        <div className="joy" style={{ left: joy.ox, top: joy.oy }}>
          <div className="joy-inner" />
          <div className="joy-knob" style={{ transform: `translate(${joy.x - joy.ox}px,${joy.y - joy.oy}px)` }} />
        </div>
      )}
      <div className="cluster">
        <button className="tb fire" {...fireProps}>{I.fire}</button>
        <button className="tb jump" {...tap(() => { inp.jump = true; })}>{I.jump}</button>
        <button className={`tb crouch ${inp.touchCrouch ? 'on' : ''}`} {...tap(() => { inp.touchCrouch = !inp.touchCrouch; })}>{I.crouch}</button>
        <button className="tb reload" {...tap(() => { inp.reload = true; })}>{I.reload}</button>
        <button className={`tb ads ${inp.touchAds ? 'on' : ''}`} {...tap(() => { inp.touchAds = !inp.touchAds; })}>{I.ads}</button>
        {(h.canPlant || h.canDefuse || h.progress > 0) && (
          <button className="tb use" {...hold((v) => { inp.touchUse = v; })}>{I.core}<small>{h.canDefuse || h.progressLabel === 'DEFUSING' ? 'DEFUSE' : 'PLANT'}</small></button>
        )}
        {h.canSwitch && <button className="tb door" {...tap(() => { inp.interact = true; })}>{I.door}</button>}
      </div>
      <div className="wbar">
        {h.hasPrimary && slotBtn('primary', '1')}
        {slotBtn('secondary', '2')}
        {slotBtn('melee', '3')}
      </div>
      <div className="tmenu">
        {h.phase === 'BUY' && <button className="tsm buy" {...tap(() => game.setBuyOpen(!h.buyOpen))}>BUY</button>}
        <button className="tsm" {...hold((v) => { inp.touchScore = v; })}>TAB</button>
        <button className="tsm" {...tap(() => game.setPaused(true))}>II</button>
      </div>
    </div>
  );
}

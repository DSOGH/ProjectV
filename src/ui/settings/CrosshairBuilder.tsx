import { useState } from 'react';
import { audio } from '../../audio/AudioEngine';
import {
  DEFAULT_CROSSHAIR, LIMITS, XHAIR_PRESETS, cloneCrosshair, decodeCrosshair, encodeCrosshair, normalizeHex,
  type CrosshairCfg, type LineSet,
} from '../../state/crosshair';
import { settingsStore } from '../../state/settings';
import { useStore } from '../../state/store';
import { CrosshairView } from '../components/CrosshairView';

type PreviewMode = 'still' | 'move' | 'fire';
const PREVIEW: Record<PreviewMode, [number, number]> = { still: [0, 0], move: [3.2, 0], fire: [0, 1.4] };

function update(fn: (c: CrosshairCfg) => void): void {
  const c = cloneCrosshair(settingsStore.get().crosshair);
  fn(c);
  settingsStore.set({ crosshair: c });
}

const val = (e: Event) => (e.target as HTMLInputElement).value;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

function Range({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="row xb-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e: Event) => onChange(Number(val(e)))} />
      <b className="num">{step < 1 ? value.toFixed(2) : value}</b>
    </label>
  );
}

function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row xb-row">
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e: Event) => onChange(checked(e))} />
    </label>
  );
}

function LineEditor({ title, which }: { title: string; which: 'inner' | 'outer' }) {
  const l = useStore(settingsStore, (s) => s.crosshair[which]);
  const set = <K extends keyof LineSet>(k: K, v: LineSet[K]) => update((c) => { c[which][k] = v; });
  return (
    <div className="xb-group">
      <h4>{title}</h4>
      <Check label="Show" value={l.on} onChange={(v) => set('on', v)} />
      <Range label="Opacity" value={l.opacity} min={LIMITS.opacity[0]} max={LIMITS.opacity[1]} step={0.05} onChange={(v) => set('opacity', v)} />
      <Range label="Length" value={l.length} min={LIMITS.length[0]} max={LIMITS.length[1]} step={1} onChange={(v) => set('length', v)} />
      <Range label="Thickness" value={l.thickness} min={LIMITS.thickness[0]} max={LIMITS.thickness[1]} step={1} onChange={(v) => set('thickness', v)} />
      <Range label="Offset" value={l.offset} min={LIMITS.offset[0]} max={LIMITS.offset[1]} step={1} onChange={(v) => set('offset', v)} />
      <Check label="Movement error" value={l.moveError} onChange={(v) => set('moveError', v)} />
      <Check label="Firing error" value={l.fireError} onChange={(v) => set('fireError', v)} />
    </div>
  );
}

/** Full crosshair builder with live preview, presets, hex colour and share codes. */
export function CrosshairBuilder() {
  const c = useStore(settingsStore, (s) => s.crosshair);
  const [mode, setMode] = useState<PreviewMode>('still');
  const [hex, setHex] = useState(c.color);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [md, fd] = PREVIEW[mode];
  const current = encodeCrosshair(c);

  const applyHex = (s: string) => {
    setHex(s);
    const h = normalizeHex(s);
    if (h) update((x) => { x.color = h; });
  };
  const doExport = () => {
    setCode(current);
    setMsg('Code ready below');
    try {
      void navigator.clipboard?.writeText(current).then(() => setMsg('Copied to clipboard'), () => undefined);
    } catch {
      /* clipboard unavailable: the code is shown in the field */
    }
  };
  const doImport = () => {
    try {
      const next = decodeCrosshair(code);
      settingsStore.set({ crosshair: next });
      setHex(next.color);
      setMsg('Crosshair imported');
      audio.ui('buy');
    } catch (err) {
      setMsg((err as Error).message);
      audio.ui('deny');
    }
  };

  return (
    <div className="xbuilder">
      <div className="xb-preview cut-sm">
        <div className="xb-scene" />
        <div className="xb-center">
          <CrosshairView cfg={c} moveDeg={md} fireDeg={fd} fov={72} halfH={Math.max(180, window.innerHeight / 2)} />
        </div>
        <div className="seg xb-mode">
          {(['still', 'move', 'fire'] as PreviewMode[]).map((m) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'still' ? 'Still' : m === 'move' ? 'Moving' : 'Firing'}</button>
          ))}
        </div>
      </div>
      <div className="xb-controls">
        <div className="xb-group">
          <h4>Colour</h4>
          <div className="row xb-row">
            <span className="swatches">
              {XHAIR_PRESETS.map(([name, col]) => (
                <button key={col} title={name} className={`swatch ${c.color === col ? 'on' : ''}`} style={{ background: col }} onClick={() => applyHex(col)} />
              ))}
            </span>
            <input className="text hex" maxLength={7} value={hex} onChange={(e: Event) => applyHex(val(e))} aria-label="Custom hex colour" />
          </div>
          <Check label="Outline" value={c.outline} onChange={(v) => update((x) => { x.outline = v; })} />
          <Range label="Outline opacity" value={c.outlineOpacity} min={0} max={1} step={0.05} onChange={(v) => update((x) => { x.outlineOpacity = v; })} />
          <Range label="Outline px" value={c.outlineThickness} min={LIMITS.outlineThickness[0]} max={LIMITS.outlineThickness[1]} step={1} onChange={(v) => update((x) => { x.outlineThickness = v; })} />
          <Check label="Center dot" value={c.dot} onChange={(v) => update((x) => { x.dot = v; })} />
          <Range label="Dot opacity" value={c.dotOpacity} min={0} max={1} step={0.05} onChange={(v) => update((x) => { x.dotOpacity = v; })} />
          <Range label="Dot size" value={c.dotSize} min={LIMITS.dotSize[0]} max={LIMITS.dotSize[1]} step={1} onChange={(v) => update((x) => { x.dotSize = v; })} />
        </div>
        <LineEditor title="Inner lines" which="inner" />
        <LineEditor title="Outer lines" which="outer" />
        <div className="xb-group">
          <h4>Share code</h4>
          <input className="text code" placeholder="Paste a PVX1 code" value={code} onChange={(e: Event) => setCode(val(e))} />
          <div className="xb-actions">
            <button className="btn small" onClick={doExport}>Export</button>
            <button className="btn small" onClick={doImport} disabled={!code.trim()}>Import</button>
            <button className="btn small ghost" onClick={() => { settingsStore.set({ crosshair: cloneCrosshair(DEFAULT_CROSSHAIR) }); setHex(DEFAULT_CROSSHAIR.color); setMsg('Reset to default'); }}>Reset</button>
          </div>
          {msg && <div className="xb-msg">{msg}</div>}
        </div>
      </div>
    </div>
  );
}

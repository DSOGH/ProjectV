import { errorGapPx, type CrosshairCfg, type LineSet } from '../../state/crosshair';

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

interface Props {
  cfg: CrosshairCfg;
  /** Movement error (degrees). */
  moveDeg: number;
  /** Firing / spray error (degrees). */
  fireDeg: number;
  fov: number;
  /** Half the viewport height in px (maps degrees to pixels like the game camera). */
  halfH: number;
  hit?: boolean;
  headHit?: boolean;
}

function Lines({ cfg, l, gap, shadow }: { cfg: CrosshairCfg; l: LineSet; gap: number; shadow: string }) {
  if (!l.on || l.length <= 0) return null;
  const len = Math.round(l.length);
  const th = Math.round(l.thickness);
  const g = Math.round(gap);
  const half = Math.floor(th / 2);
  const bg = rgba(cfg.color, l.opacity);
  const base = { background: bg, boxShadow: shadow } as Record<string, string>;
  return (
    <>
      <i style={{ ...base, width: `${len}px`, height: `${th}px`, transform: `translate(${-g - len}px,${-half}px)` }} />
      <i style={{ ...base, width: `${len}px`, height: `${th}px`, transform: `translate(${g + (th % 2)}px,${-half}px)` }} />
      <i style={{ ...base, width: `${th}px`, height: `${len}px`, transform: `translate(${-half}px,${-g - len}px)` }} />
      <i style={{ ...base, width: `${th}px`, height: `${len}px`, transform: `translate(${-half}px,${g + (th % 2)}px)` }} />
    </>
  );
}

/** Crosshair renderer shared by the HUD and the Settings live preview. */
export function CrosshairView({ cfg, moveDeg, fireDeg, fov, halfH, hit, headHit }: Props) {
  const shadow = cfg.outline ? `0 0 0 ${cfg.outlineThickness}px rgba(0,0,0,${cfg.outlineOpacity})` : 'none';
  const gi = cfg.inner.offset + errorGapPx(cfg.inner, moveDeg, fireDeg, fov, halfH);
  const go = cfg.outer.offset + errorGapPx(cfg.outer, moveDeg, fireDeg, fov, halfH);
  const ds = Math.round(cfg.dotSize);
  return (
    <div className="xh">
      <Lines cfg={cfg} l={cfg.inner} gap={gi} shadow={shadow} />
      <Lines cfg={cfg} l={cfg.outer} gap={go} shadow={shadow} />
      {cfg.dot && (
        <i style={{ background: rgba(cfg.color, cfg.dotOpacity), boxShadow: shadow, width: `${ds}px`, height: `${ds}px`, transform: `translate(${-Math.floor(ds / 2)}px,${-Math.floor(ds / 2)}px)` }} />
      )}
      {hit && <div className={`hitmark ${headHit ? 'head' : ''}`} />}
    </div>
  );
}

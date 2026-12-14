// Crosshair profile: data model, defaults and a compact share code (original format "PVX1").

export interface LineSet {
  on: boolean;
  /** 0..1 */
  opacity: number;
  /** px */
  length: number;
  /** px */
  thickness: number;
  /** Gap from the centre (px). */
  offset: number;
  /** Lines spread apart while moving. */
  moveError: boolean;
  /** Lines spread apart while spraying. */
  fireError: boolean;
}

export interface CrosshairCfg {
  /** #RRGGBB */
  color: string;
  outline: boolean;
  outlineOpacity: number;
  outlineThickness: number;
  dot: boolean;
  dotOpacity: number;
  dotSize: number;
  inner: LineSet;
  outer: LineSet;
}

export const XHAIR_PRESETS: Array<[string, string]> = [
  ['Cyan', '#2EC4B6'],
  ['Green', '#7CFC5A'],
  ['White', '#FFFFFF'],
  ['Red', '#FF5A4E'],
  ['Yellow', '#FFE45A'],
];

export const DEFAULT_CROSSHAIR: CrosshairCfg = {
  color: '#2EC4B6',
  outline: true,
  outlineOpacity: 0.5,
  outlineThickness: 1,
  dot: false,
  dotOpacity: 1,
  dotSize: 2,
  inner: { on: true, opacity: 0.9, length: 6, thickness: 2, offset: 3, moveError: false, fireError: true },
  outer: { on: false, opacity: 0.4, length: 2, thickness: 2, offset: 10, moveError: true, fireError: true },
};

export const cloneCrosshair = (c: CrosshairCfg): CrosshairCfg => ({ ...c, inner: { ...c.inner }, outer: { ...c.outer } });

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const HEX = /^#?([0-9a-fA-F]{6})$/;

export function normalizeHex(s: string): string | null {
  const m = HEX.exec(s.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
}

/** Limits shared by the builder sliders and the decoder. */
export const LIMITS = {
  opacity: [0, 1],
  length: [0, 20],
  thickness: [1, 10],
  offset: [0, 20],
  outlineThickness: [1, 3],
  dotSize: [1, 6],
} as const;

const n1 = (v: number) => String(Math.round(v * 100) / 100);
const b = (v: boolean) => (v ? '1' : '0');

function encLine(l: LineSet): string {
  return [b(l.on), n1(l.opacity), n1(l.length), n1(l.thickness), n1(l.offset), b(l.moveError), b(l.fireError)].join(',');
}

/** Share code, e.g. `PVX1;c2EC4B6;o1,0.5,1;d0,1,2;i1,0.9,6,2,3,0,1;e0,0.4,2,2,10,1,1`. */
export function encodeCrosshair(c: CrosshairCfg): string {
  return [
    'PVX1',
    `c${c.color.replace('#', '').toUpperCase()}`,
    `o${b(c.outline)},${n1(c.outlineOpacity)},${n1(c.outlineThickness)}`,
    `d${b(c.dot)},${n1(c.dotOpacity)},${n1(c.dotSize)}`,
    `i${encLine(c.inner)}`,
    `e${encLine(c.outer)}`,
  ].join(';');
}

function decLine(s: string): LineSet {
  const p = s.split(',');
  if (p.length !== 7) throw new Error('bad line set');
  const num = (i: number) => Number(p[i]);
  return {
    on: p[0] === '1',
    opacity: clamp(num(1), LIMITS.opacity[0], LIMITS.opacity[1]),
    length: clamp(num(2), LIMITS.length[0], LIMITS.length[1]),
    thickness: clamp(num(3), LIMITS.thickness[0], LIMITS.thickness[1]),
    offset: clamp(num(4), LIMITS.offset[0], LIMITS.offset[1]),
    moveError: p[5] === '1',
    fireError: p[6] === '1',
  };
}

/** Parses a share code. Throws an Error with a readable message on invalid input. */
export function decodeCrosshair(code: string): CrosshairCfg {
  const parts = code.trim().split(';');
  if (parts[0] !== 'PVX1') throw new Error('Not a crosshair code (expected PVX1…)');
  const out = cloneCrosshair(DEFAULT_CROSSHAIR);
  const seen = new Set<string>();
  for (const part of parts.slice(1)) {
    const k = part[0];
    const v = part.slice(1);
    seen.add(k);
    if (k === 'c') {
      const hex = normalizeHex(v);
      if (!hex) throw new Error('Invalid colour');
      out.color = hex;
    } else if (k === 'o' || k === 'd') {
      const p = v.split(',');
      if (p.length !== 3) throw new Error('Invalid code');
      const on = p[0] === '1';
      const op = clamp(Number(p[1]), 0, 1);
      if (k === 'o') {
        out.outline = on;
        out.outlineOpacity = op;
        out.outlineThickness = clamp(Number(p[2]), LIMITS.outlineThickness[0], LIMITS.outlineThickness[1]);
      } else {
        out.dot = on;
        out.dotOpacity = op;
        out.dotSize = clamp(Number(p[2]), LIMITS.dotSize[0], LIMITS.dotSize[1]);
      }
    } else if (k === 'i') out.inner = decLine(v);
    else if (k === 'e') out.outer = decLine(v);
    else throw new Error('Invalid code');
  }
  if (!seen.has('c')) throw new Error('Invalid code');
  return out;
}

/** Fills missing fields of a stored (possibly older) profile with defaults. */
export function sanitizeCrosshair(raw: unknown, legacyColor?: string): CrosshairCfg {
  const base = cloneCrosshair(DEFAULT_CROSSHAIR);
  if (legacyColor && normalizeHex(legacyColor)) base.color = normalizeHex(legacyColor) as string;
  if (!raw || typeof raw !== 'object') return base;
  try {
    return decodeCrosshair(encodeCrosshair({ ...base, ...(raw as Partial<CrosshairCfg>), inner: { ...base.inner, ...((raw as CrosshairCfg).inner ?? {}) }, outer: { ...base.outer, ...((raw as CrosshairCfg).outer ?? {}) } }));
  } catch {
    return base;
  }
}

/** Pixel gap added to a line set for the current error (degrees mapped through the FOV). */
export function errorGapPx(line: LineSet, moveDeg: number, fireDeg: number, fovDeg: number, halfHeightPx: number): number {
  const deg = (line.moveError ? moveDeg : 0) + (line.fireError ? fireDeg : 0);
  if (deg <= 0) return 0;
  const px = (Math.tan((deg * Math.PI) / 180) / Math.tan((fovDeg * Math.PI) / 360)) * halfHeightPx;
  return Math.min(60, px);
}

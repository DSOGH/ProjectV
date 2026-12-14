// Map data format. Maps are authored as an ASCII grid (2 m cells) plus explicit extra boxes,
// stairs, sites, callouts, doors and bot strategy points. `compileMap` turns this into boxes.

export type MatTag = 'floor' | 'wall' | 'crate' | 'metal' | 'low' | 'trim' | 'roof' | 'stall' | 'lamp';
export type SiteId = 'A' | 'B' | 'C';
export type P3 = readonly [number, number, number];

export interface BoxDef {
  min: P3;
  max: P3;
  mat: MatTag;
  /** Thin enough for bullets to penetrate (subject to weapon tier). */
  pen?: boolean;
  /** Visual only (no collision). */
  ghost?: boolean;
}

export interface StairsDef {
  /** Footprint in world XZ. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Bottom and top heights. */
  y0: number;
  y1: number;
  /** Direction in which the stairs rise. */
  dir: '+x' | '-x' | '+z' | '-z';
  steps: number;
  mat: MatTag;
}

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface SiteDef {
  id: SiteId;
  /** Plantable volume. */
  min: P3;
  max: P3;
  /** Preferred plant spots for bots. */
  plant: P3[];
}

export interface CalloutDef extends Rect {
  name: string;
  /** Optional height band (for stacked areas such as catwalks). */
  minY?: number;
}

export interface SpawnDef {
  /** Spawn area center & half size; players are distributed inside. */
  center: P3;
  half: readonly [number, number];
  /** Facing direction (radians, yaw convention of sim/math). */
  yaw: number;
}

export interface DoorDef {
  id: string;
  label: string;
  min: P3;
  max: P3;
  /** Wall switch positions (interact within ~1.8 m). */
  switches: P3[];
}

export interface HoldPoint {
  p: P3;
  /** Point to watch from this spot. */
  look: P3;
}

export interface StrategyDef {
  /** Attacker gathering points per site (multiple approaches allowed). */
  staging: Partial<Record<SiteId, P3[][]>>;
  /** Angles to clear inside the site, in order. */
  entry: Partial<Record<SiteId, P3[]>>;
  postPlant: Partial<Record<SiteId, HoldPoint[]>>;
  /** Defender anchor spots per site. */
  defend: Partial<Record<SiteId, HoldPoint[]>>;
  /** Defender spots for mid / rotators. */
  mid: HoldPoint[];
}

export interface TeleporterDef {
  id: string;
  from: P3;
  to: P3;
  /** Yaw after arriving. */
  yaw: number;
}

export interface PropDef {
  kind: 'barrel';
  p: P3;
}

export interface MapTheme {
  skyTop: number;
  skyBottom: number;
  fog: number;
  sun: P3;
  sunColor: number;
  ambient: number;
  wallA: number;
  wallB: number;
  floor: number;
  accent: number;
}

export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  /** ASCII rows, north (−Z) first. 2 m cells. */
  grid: string[];
  cell: number;
  /** Extra boxes beyond the grid (catwalks, roofs, railings, pillars). */
  extra: BoxDef[];
  stairs: StairsDef[];
  spawns: { atk: SpawnDef; def: SpawnDef };
  barriers: { atk: Rect[]; def: Rect[] };
  sites: SiteDef[];
  callouts: CalloutDef[];
  doors: DoorDef[];
  teleporters: TeleporterDef[];
  /** Instanced decorative props with simple box collision. */
  props?: PropDef[];
  strategy: StrategyDef;
  theme: MapTheme;
}

/** Grid legend: char → (height, material, penetrable). '.' and 'd' and '/' are floor. */
export const GRID_LEGEND: Record<string, { h: number; mat: MatTag; pen: boolean }> = {
  '#': { h: 6, mat: 'wall', pen: false },
  w: { h: 6, mat: 'wall', pen: true },
  /** Crouch-peek height. */
  x: { h: 1.0, mat: 'crate', pen: true },
  /** Full cover. */
  X: { h: 2.2, mat: 'crate', pen: true },
  B: { h: 3.2, mat: 'metal', pen: false },
  /** Head-glitch height. */
  h: { h: 1.4, mat: 'low', pen: true },
  /** Raised walkable platform (loading dock). */
  P: { h: 1.2, mat: 'metal', pen: false },
  m: { h: 1.0, mat: 'stall', pen: true },
  q: { h: 2.3, mat: 'wall', pen: false },
};

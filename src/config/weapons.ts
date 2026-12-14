// Arsenal definitions (original names, genre-standard roles). All tuning lives here.

export type WeaponId =
  | 'pike'
  | 'scatter'
  | 'wasp'
  | 'whisper'
  | 'marshal'
  | 'hornet'
  | 'wraith'
  | 'mastiff'
  | 'warden'
  | 'halcyon'
  | 'ironclad'
  | 'longbow'
  | 'blade';

export type WeaponCategory = 'sidearm' | 'smg' | 'rifle' | 'sniper' | 'melee';
export type Slot = 'primary' | 'secondary' | 'melee' | 'charge';
export type FireMode = 'semi' | 'auto' | 'bolt' | 'melee';
export type AudioClass = 'pistol' | 'heavyPistol' | 'shotgun' | 'smg' | 'rifle' | 'suppressed' | 'sniper' | 'melee';

export interface DamageBand {
  /** Band applies from this distance (m) onward. */
  from: number;
  head: number;
  body: number;
  leg: number;
}

export interface SpreadDef {
  /** Base error in degrees when standing still (first shot). */
  base: number;
  /** Extra error at full running speed (degrees). Walking yields ~1/3 because it scales with speed. */
  move: number;
  /** Extra error while airborne. */
  jump: number;
  /** Multiplier while crouched. */
  crouchMult: number;
  /** Multiplier while aiming down sights. */
  adsMult: number;
  /** Added error per sprayed shot (degrees). */
  sprayGrowth: number;
  /** Cap on spray-induced error (degrees). */
  sprayMax: number;
}

export interface RecoilDef {
  /** Opening bullets (after the first) that stay tight before the climb starts. */
  tightShots?: number;
  /** Vertical climb per shot (degrees) for the `climbShots` shots after the tight opening. */
  climb: number;
  climbShots: number;
  /** Vertical climb per shot after `climbShots`. */
  tailClimb: number;
  /** Horizontal sway amplitude (degrees) after `climbShots`. */
  swayAmp: number;
  /** Radians of sway phase advanced per shot. */
  swayFreq: number;
  /** Seconds after the last shot before recovery starts. */
  recoveryDelay: number;
  /** Spray shots recovered per second. */
  recoveryRate: number;
  /** Fraction of recoil that visually moves the camera (rest only moves bullets). */
  viewKick: number;
}

export interface AltFireDef {
  kind: 'burst' | 'zoom' | 'heavy';
  /** Rounds per burst (burst kind). */
  burst?: number;
  /** Rate inside a burst (rounds/s). */
  burstRate?: number;
  /** Spread multiplier for alt fire. */
  spreadMult?: number;
  /** Zoom levels (FOV multipliers) for scoped weapons. */
  zoom?: number[];
  /** When true, the alt (ADS) action changes the fire mode to burst instead of zooming. */
  adsBurst?: boolean;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  slot: Slot;
  role: string;
  cost: number;
  mag: number;
  reserve: number;
  fireMode: FireMode;
  /** Rounds per second. */
  rate: number;
  pellets: number;
  damage: DamageBand[];
  /** Max effective range (m). */
  range: number;
  equipTime: number;
  reloadTime: number;
  emptyReloadTime: number;
  spread: SpreadDef;
  recoil: RecoilDef;
  alt?: AltFireDef;
  /** ADS FOV multiplier (1 = no zoom). */
  adsZoom: number;
  /** 0 = low, 1 = medium, 2 = high wall penetration. */
  penetration: 0 | 1 | 2;
  /** Movement speed multiplier while held. */
  moveMult: number;
  suppressed: boolean;
  audio: AudioClass;
}

const RIFLE_SPREAD: SpreadDef = { base: 0.25, move: 5.2, jump: 9, crouchMult: 0.72, adsMult: 0.75, sprayGrowth: 0.18, sprayMax: 2.6 };

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pike: {
    id: 'pike', name: 'Pike', category: 'sidearm', slot: 'secondary', role: 'Free pistol',
    cost: 0, mag: 12, reserve: 36, fireMode: 'semi', rate: 6.75, pellets: 1,
    damage: [ { from: 0, head: 78, body: 26, leg: 22 }, { from: 30, head: 66, body: 22, leg: 18 } ],
    range: 80, equipTime: 0.75, reloadTime: 1.5, emptyReloadTime: 1.5,
    spread: { base: 0.4, move: 3, jump: 6, crouchMult: 0.9, adsMult: 0.8, sprayGrowth: 0.45, sprayMax: 3 },
    recoil: { climb: 0.9, climbShots: 3, tailClimb: 0.25, swayAmp: 0.6, swayFreq: 1.1, recoveryDelay: 0.12, recoveryRate: 9, viewKick: 0.35 },
    alt: { kind: 'burst', burst: 3, burstRate: 13, spreadMult: 1.9 },
    adsZoom: 1, penetration: 0, moveMult: 1, suppressed: false, audio: 'pistol',
  },
  scatter: {
    id: 'scatter', name: 'Scatter', category: 'sidearm', slot: 'secondary', role: 'Shotgun pistol',
    cost: 300, mag: 2, reserve: 6, fireMode: 'semi', rate: 3.3, pellets: 15,
    damage: [ { from: 0, head: 22, body: 11, leg: 9 }, { from: 8, head: 15, body: 8, leg: 6 }, { from: 12, head: 6, body: 3, leg: 3 } ],
    range: 40, equipTime: 0.75, reloadTime: 1.75, emptyReloadTime: 1.75,
    spread: { base: 3.4, move: 1.5, jump: 3, crouchMult: 1, adsMult: 1, sprayGrowth: 0, sprayMax: 0 },
    recoil: { climb: 2.2, climbShots: 2, tailClimb: 0.5, swayAmp: 0.4, swayFreq: 1.4, recoveryDelay: 0.2, recoveryRate: 6, viewKick: 0.5 },
    adsZoom: 1, penetration: 0, moveMult: 1, suppressed: false, audio: 'shotgun',
  },
  wasp: {
    id: 'wasp', name: 'Wasp', category: 'sidearm', slot: 'secondary', role: 'Auto pistol',
    cost: 450, mag: 13, reserve: 39, fireMode: 'auto', rate: 10, pellets: 1,
    damage: [ { from: 0, head: 78, body: 26, leg: 22 }, { from: 20, head: 66, body: 22, leg: 18 } ],
    range: 60, equipTime: 0.75, reloadTime: 1.5, emptyReloadTime: 1.5,
    spread: { base: 1.6, move: 2.5, jump: 6, crouchMult: 0.9, adsMult: 0.8, sprayGrowth: 0.35, sprayMax: 3.5 },
    recoil: { climb: 0.7, climbShots: 5, tailClimb: 0.2, swayAmp: 1.4, swayFreq: 0.8, recoveryDelay: 0.15, recoveryRate: 10, viewKick: 0.3 },
    adsZoom: 1, penetration: 0, moveMult: 1, suppressed: false, audio: 'pistol',
  },
  whisper: {
    id: 'whisper', name: 'Whisper', category: 'sidearm', slot: 'secondary', role: 'Suppressed pistol',
    cost: 500, mag: 15, reserve: 45, fireMode: 'semi', rate: 5, pellets: 1,
    damage: [ { from: 0, head: 105, body: 30, leg: 25 }, { from: 20, head: 88, body: 25, leg: 21 } ],
    range: 80, equipTime: 0.75, reloadTime: 1.5, emptyReloadTime: 1.5,
    spread: { base: 0.3, move: 3, jump: 6, crouchMult: 0.9, adsMult: 0.75, sprayGrowth: 0.5, sprayMax: 3 },
    recoil: { climb: 1.0, climbShots: 3, tailClimb: 0.3, swayAmp: 0.5, swayFreq: 1.2, recoveryDelay: 0.14, recoveryRate: 8, viewKick: 0.35 },
    adsZoom: 1.15, penetration: 0, moveMult: 1, suppressed: true, audio: 'suppressed',
  },
  marshal: {
    id: 'marshal', name: 'Marshal', category: 'sidearm', slot: 'secondary', role: 'Heavy pistol',
    cost: 800, mag: 6, reserve: 24, fireMode: 'semi', rate: 2, pellets: 1,
    damage: [ { from: 0, head: 159, body: 55, leg: 46 }, { from: 30, head: 145, body: 50, leg: 43 } ],
    range: 90, equipTime: 1.0, reloadTime: 2.25, emptyReloadTime: 2.25,
    spread: { base: 0.25, move: 4, jump: 8, crouchMult: 0.85, adsMult: 0.7, sprayGrowth: 1.2, sprayMax: 4 },
    recoil: { climb: 2.6, climbShots: 2, tailClimb: 1, swayAmp: 0.8, swayFreq: 1.3, recoveryDelay: 0.2, recoveryRate: 4, viewKick: 0.5 },
    adsZoom: 1.15, penetration: 2, moveMult: 1, suppressed: false, audio: 'heavyPistol',
  },
  hornet: {
    id: 'hornet', name: 'Hornet', category: 'smg', slot: 'primary', role: 'Light SMG',
    cost: 1100, mag: 20, reserve: 100, fireMode: 'auto', rate: 16, pellets: 1,
    damage: [ { from: 0, head: 67, body: 27, leg: 23 }, { from: 20, head: 58, body: 23, leg: 19 } ],
    range: 60, equipTime: 0.75, reloadTime: 2.0, emptyReloadTime: 2.0,
    spread: { base: 0.9, move: 1.5, jump: 5, crouchMult: 0.9, adsMult: 0.8, sprayGrowth: 0.22, sprayMax: 3 },
    recoil: { tightShots: 2, climb: 0.45, climbShots: 6, tailClimb: 0.1, swayAmp: 1.2, swayFreq: 0.6, recoveryDelay: 0.12, recoveryRate: 14, viewKick: 0.25 },
    adsZoom: 1.15, penetration: 0, moveMult: 1.0, suppressed: false, audio: 'smg',
  },
  wraith: {
    id: 'wraith', name: 'Wraith', category: 'smg', slot: 'primary', role: 'SMG',
    cost: 1600, mag: 30, reserve: 90, fireMode: 'auto', rate: 13.33, pellets: 1,
    damage: [ { from: 0, head: 78, body: 26, leg: 22 }, { from: 15, head: 66, body: 22, leg: 18 } ],
    range: 70, equipTime: 0.75, reloadTime: 2.25, emptyReloadTime: 2.25,
    spread: { base: 0.5, move: 1.6, jump: 5, crouchMult: 0.9, adsMult: 0.7, sprayGrowth: 0.18, sprayMax: 2.4 },
    recoil: { tightShots: 2, climb: 0.4, climbShots: 7, tailClimb: 0.1, swayAmp: 1.0, swayFreq: 0.55, recoveryDelay: 0.12, recoveryRate: 14, viewKick: 0.25 },
    adsZoom: 1.15, penetration: 1, moveMult: 1.0, suppressed: true, audio: 'suppressed',
  },
  mastiff: {
    id: 'mastiff', name: 'Mastiff', category: 'rifle', slot: 'primary', role: 'Burst rifle',
    cost: 2050, mag: 24, reserve: 48, fireMode: 'auto', rate: 10, pellets: 1,
    damage: [ { from: 0, head: 116, body: 35, leg: 29 }, { from: 30, head: 105, body: 32, leg: 27 } ],
    range: 100, equipTime: 1.0, reloadTime: 2.5, emptyReloadTime: 2.5,
    spread: { ...RIFLE_SPREAD, base: 0.35, sprayGrowth: 0.2 },
    recoil: { tightShots: 2, climb: 0.55, climbShots: 6, tailClimb: 0.15, swayAmp: 0.9, swayFreq: 0.7, recoveryDelay: 0.14, recoveryRate: 11, viewKick: 0.3 },
    alt: { kind: 'burst', burst: 3, burstRate: 15, spreadMult: 0.6, adsBurst: true },
    adsZoom: 1.25, penetration: 1, moveMult: 0.95, suppressed: false, audio: 'rifle',
  },
  warden: {
    id: 'warden', name: 'Warden', category: 'rifle', slot: 'primary', role: 'DMR',
    cost: 2250, mag: 12, reserve: 36, fireMode: 'semi', rate: 6.5, pellets: 1,
    damage: [ { from: 0, head: 195, body: 65, leg: 49 }, { from: 50, head: 180, body: 60, leg: 45 } ],
    range: 120, equipTime: 1.0, reloadTime: 2.5, emptyReloadTime: 2.5,
    spread: { base: 0.15, move: 3.6, jump: 8, crouchMult: 0.85, adsMult: 0.5, sprayGrowth: 0.6, sprayMax: 3 },
    recoil: { climb: 1.2, climbShots: 3, tailClimb: 0.4, swayAmp: 0.6, swayFreq: 1.1, recoveryDelay: 0.15, recoveryRate: 7, viewKick: 0.45 },
    adsZoom: 1.5, penetration: 2, moveMult: 0.95, suppressed: false, audio: 'rifle',
  },
  halcyon: {
    id: 'halcyon', name: 'Halcyon', category: 'rifle', slot: 'primary', role: 'Suppressed rifle',
    cost: 2900, mag: 30, reserve: 60, fireMode: 'auto', rate: 11, pellets: 1,
    damage: [ { from: 0, head: 156, body: 39, leg: 33 }, { from: 15, head: 140, body: 35, leg: 29 } ],
    range: 120, equipTime: 1.0, reloadTime: 2.5, emptyReloadTime: 2.5,
    spread: { ...RIFLE_SPREAD, base: 0.2, sprayGrowth: 0.16 },
    recoil: { tightShots: 3, climb: 0.48, climbShots: 7, tailClimb: 0.12, swayAmp: 0.9, swayFreq: 0.62, recoveryDelay: 0.13, recoveryRate: 12, viewKick: 0.3 },
    adsZoom: 1.25, penetration: 1, moveMult: 0.95, suppressed: true, audio: 'suppressed',
  },
  ironclad: {
    id: 'ironclad', name: 'Ironclad', category: 'rifle', slot: 'primary', role: 'Tap rifle',
    cost: 2900, mag: 25, reserve: 50, fireMode: 'auto', rate: 9.75, pellets: 1,
    damage: [ { from: 0, head: 160, body: 40, leg: 34 } ],
    range: 120, equipTime: 1.0, reloadTime: 2.5, emptyReloadTime: 2.5,
    spread: { ...RIFLE_SPREAD, base: 0.25, sprayGrowth: 0.22 },
    recoil: { tightShots: 3, climb: 0.62, climbShots: 6, tailClimb: 0.15, swayAmp: 1.15, swayFreq: 0.58, recoveryDelay: 0.14, recoveryRate: 10, viewKick: 0.32 },
    adsZoom: 1.25, penetration: 1, moveMult: 0.95, suppressed: false, audio: 'rifle',
  },
  longbow: {
    id: 'longbow', name: 'Longbow', category: 'sniper', slot: 'primary', role: 'Bolt sniper',
    cost: 4700, mag: 5, reserve: 10, fireMode: 'bolt', rate: 0.6, pellets: 1,
    damage: [ { from: 0, head: 255, body: 150, leg: 127 } ],
    range: 200, equipTime: 1.25, reloadTime: 3.7, emptyReloadTime: 3.7,
    spread: { base: 4.5, move: 5, jump: 10, crouchMult: 0.9, adsMult: 0, sprayGrowth: 0, sprayMax: 0 },
    recoil: { climb: 4, climbShots: 1, tailClimb: 0, swayAmp: 0, swayFreq: 0, recoveryDelay: 0.3, recoveryRate: 3, viewKick: 0.6 },
    alt: { kind: 'zoom', zoom: [2.5, 5] },
    adsZoom: 2.5, penetration: 2, moveMult: 0.9, suppressed: false, audio: 'sniper',
  },
  blade: {
    id: 'blade', name: 'Field Blade', category: 'melee', slot: 'melee', role: 'Melee',
    cost: 0, mag: 0, reserve: 0, fireMode: 'melee', rate: 2.2, pellets: 1,
    damage: [ { from: 0, head: 50, body: 50, leg: 50 } ],
    range: 2.4, equipTime: 0.5, reloadTime: 0, emptyReloadTime: 0,
    spread: { base: 0, move: 0, jump: 0, crouchMult: 1, adsMult: 1, sprayGrowth: 0, sprayMax: 0 },
    recoil: { climb: 0, climbShots: 0, tailClimb: 0, swayAmp: 0, swayFreq: 0, recoveryDelay: 0, recoveryRate: 1, viewKick: 0 },
    alt: { kind: 'heavy' },
    adsZoom: 1, penetration: 0, moveMult: 1.1, suppressed: false, audio: 'melee',
  },
};

export const MELEE_HEAVY_DAMAGE = 75;
export const MELEE_HEAVY_RATE = 1.0;

export const BUYABLE_WEAPONS: WeaponId[] = [
  'pike', 'scatter', 'wasp', 'whisper', 'marshal',
  'hornet', 'wraith', 'mastiff', 'warden', 'halcyon', 'ironclad', 'longbow',
];

export interface ShieldDef {
  id: 'light' | 'heavy';
  name: string;
  cost: number;
  amount: number;
}

export const SHIELDS: Record<'light' | 'heavy', ShieldDef> = {
  light: { id: 'light', name: 'Light Shield', cost: 400, amount: 25 },
  heavy: { id: 'heavy', name: 'Heavy Shield', cost: 1000, amount: 50 },
};

/** Wall thickness (m) each penetration tier can shoot through, and damage kept afterwards. */
export const PENETRATION = [
  { maxThickness: 0.25, keep: 0.5 },
  { maxThickness: 0.6, keep: 0.6 },
  { maxThickness: 1.2, keep: 0.75 },
] as const;

export function weaponDef(id: WeaponId): WeaponDef {
  return WEAPONS[id];
}

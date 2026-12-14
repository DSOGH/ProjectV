import type { WeaponId } from '../config/weapons';
import type { RoundBanner } from '../sim/Match';
import { createStore } from './store';

export type Screen = 'menu' | 'match';
export type MenuTab = 'play' | 'collection' | 'store' | 'settings';

export const appStore = createStore({ screen: 'menu' as Screen, tab: 'play' as MenuTab });

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  killerTeam: number;
  victimTeam: number;
  weapon: string;
  headshot: boolean;
}

export interface ScoreRow {
  id: number;
  name: string;
  team: number;
  alive: boolean;
  k: number;
  d: number;
  a: number;
  credits: number;
  weapon: string;
  shield: number;
  isPlayer: boolean;
}

export interface ReportRow {
  name: string;
  dealt: number;
  dealtHits: string;
  taken: number;
  takenHits: string;
}

export interface HudState {
  health: number;
  shield: number;
  ammo: number;
  reserve: number;
  weaponName: string;
  weaponId: WeaponId;
  slot: string;
  hasPrimary: boolean;
  credits: number;
  phase: string;
  timer: number;
  round: number;
  scoreUs: number;
  scoreThem: number;
  side: 'atk' | 'def';
  aliveUs: number;
  aliveThem: number;
  callout: string;
  hasCharge: boolean;
  canPlant: boolean;
  canDefuse: boolean;
  canSwitch: boolean;
  progress: number;
  progressLabel: string;
  planted: boolean;
  chargeTimer: number;
  alive: boolean;
  spectating: string;
  reloading: number;
  ads: boolean;
  zoom: number;
  spread: number;
  fov: number;
  buyOpen: boolean;
  scoreOpen: boolean;
  paused: boolean;
  banner: { title: string; sub: RoundBanner[]; won: boolean; key: number } | null;
  feed: KillFeedEntry[];
  rows: ScoreRow[];
  report: ReportRow[];
  hitMarker: number;
  damageDir: { angle: number; key: number } | null;
  fps: number;
  matchOver: { won: boolean; score: string } | null;
  flash: number;
  centerMsg: string;
}

export const initialHud = (): HudState => ({
  health: 100, shield: 0, ammo: 0, reserve: 0, weaponName: '', weaponId: 'pike', slot: 'secondary', hasPrimary: false,
  credits: 800, phase: 'BUY', timer: 30, round: 1, scoreUs: 0, scoreThem: 0, side: 'atk', aliveUs: 5, aliveThem: 5,
  callout: '', hasCharge: false, canPlant: false, canDefuse: false, canSwitch: false, progress: 0, progressLabel: '',
  planted: false, chargeTimer: 0, alive: true, spectating: '', reloading: 0, ads: false, zoom: 0, spread: 0, fov: 72,
  buyOpen: false, scoreOpen: false, paused: false, banner: null, feed: [], rows: [], report: [], hitMarker: 0,
  damageDir: null, fps: 0, matchOver: null, flash: 0, centerMsg: '',
});

export const hudStore = createStore<HudState>(initialHud());

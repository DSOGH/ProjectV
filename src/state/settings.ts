import type { Difficulty } from '../config/bots';
import type { MatchMode } from '../config/timings';
import { createStore } from './store';
import { DEFAULT_CROSSHAIR, cloneCrosshair, sanitizeCrosshair, type CrosshairCfg } from './crosshair';

export interface Settings {
  sensX: number;
  sensY: number;
  adsMult: number;
  touch: 'auto' | 'on' | 'off';
  buttonScale: number;
  touchSens: number;
  aimAssist: boolean;
  leftHanded: boolean;
  renderScale: number;
  shadows: boolean;
  showFps: boolean;
  masterVol: number;
  sfxVol: number;
  mode: MatchMode;
  difficulty: Difficulty;
  infiniteCredits: boolean;
  infiniteAmmo: boolean;
  crosshair: CrosshairCfg;
  playerName: string;
}

const DEFAULTS: Settings = {
  sensX: 1, sensY: 1, adsMult: 0.8, touch: 'auto', buttonScale: 1, touchSens: 1, aimAssist: true, leftHanded: false,
  renderScale: 1, shadows: true, showFps: false, masterVol: 0.8, sfxVol: 0.9,
  mode: 'swiftplay', difficulty: 'medium', infiniteCredits: false, infiniteAmmo: false,
  crosshair: cloneCrosshair(DEFAULT_CROSSHAIR), playerName: 'You',
};

const KEY = 'pvm.settings.v1';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings> & { crosshairColor?: string };
      const crosshair = sanitizeCrosshair(parsed.crosshair, parsed.crosshairColor);
      delete parsed.crosshairColor;
      return { ...DEFAULTS, ...parsed, crosshair };
    }
  } catch {
    /* storage unavailable: use defaults */
  }
  return { ...DEFAULTS };
}

export const settingsStore = createStore<Settings>(load());

settingsStore.subscribe(() => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settingsStore.get()));
  } catch {
    /* storage unavailable: settings stay in memory */
  }
});

export function isTouchMode(): boolean {
  const t = settingsStore.get().touch;
  if (t === 'on') return true;
  if (t === 'off') return false;
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

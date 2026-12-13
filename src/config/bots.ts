// Bot difficulty profiles.
export type Difficulty = 'easy' | 'medium' | 'hard' | 'elite';

export interface BotProfile {
  label: string;
  /** Reaction time before the first shot at a newly seen enemy (s). */
  reaction: number;
  /** Initial aim error (degrees) that settles over `settle` seconds. */
  aimError: number;
  settle: number;
  /** Residual jitter after settling (degrees). */
  jitter: number;
  /** Chance to aim for the head when acquiring a target. */
  headChance: number;
  /** Chance to stop moving before shooting. */
  counterStrafe: number;
  /** Max turn speed (degrees/s). */
  turnSpeed: number;
  /** Crosshair placement quality 0..1 (pre-aims at head height around corners). */
  placement: number;
  /** Rounds per burst before pausing to reset recoil. */
  burst: number;
}

export const DIFFICULTIES: Record<Difficulty, BotProfile> = {
  easy: { label: 'Easy', reaction: 0.6, aimError: 9, settle: 0.9, jitter: 1.6, headChance: 0.12, counterStrafe: 0.2, turnSpeed: 240, placement: 0.2, burst: 6 },
  medium: { label: 'Medium', reaction: 0.4, aimError: 6, settle: 0.6, jitter: 0.9, headChance: 0.28, counterStrafe: 0.5, turnSpeed: 380, placement: 0.5, burst: 5 },
  hard: { label: 'Hard', reaction: 0.25, aimError: 4, settle: 0.4, jitter: 0.5, headChance: 0.45, counterStrafe: 0.8, turnSpeed: 560, placement: 0.75, burst: 4 },
  elite: { label: 'Elite', reaction: 0.16, aimError: 2.5, settle: 0.28, jitter: 0.25, headChance: 0.65, counterStrafe: 0.95, turnSpeed: 800, placement: 0.95, burst: 3 },
};

export const BOT_NAMES = [
  'Ferro', 'Quill', 'Rune', 'Vesper', 'Cobalt', 'Juno', 'Brask', 'Halden', 'Mire', 'Sable',
  'Tamsin', 'Okoro', 'Lyric', 'Pallas', 'Wren', 'Doran', 'Kestrel', 'Nadia', 'Ostin', 'Zephra',
];

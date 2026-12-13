// Round / charge timings in seconds.
export const TIMINGS = {
  buy: 30,
  round: 100,
  plant: 4.0,
  defuse: 7.0,
  defuseCheckpoint: 3.5,
  charge: 45,
  end: 7,
  halftime: 6,
  /** Radius (m) of the detonation that kills everything inside it. */
  detonationRadius: 14,
  /** Site doors stay closed for this long after a switch is used. */
  doorClosed: 10,
  doorCooldown: 6,
} as const;

export type MatchMode = 'standard' | 'swiftplay';

export interface ModeRules {
  winTarget: number;
  /** Sides swap after this many rounds. */
  swapAfter: number;
  /** Overtime when both teams reach winTarget - 1. */
  overtime: boolean;
  label: string;
}

export const MODES: Record<MatchMode, ModeRules> = {
  standard: { winTarget: 13, swapAfter: 12, overtime: true, label: 'Standard' },
  swiftplay: { winTarget: 5, swapAfter: 4, overtime: false, label: 'Swiftplay' },
};

/** Charge countdown beep interval (s) for the given remaining time. */
export function chargeBeepInterval(remaining: number): number {
  if (remaining < 5) return 1 / 8;
  if (remaining < 10) return 1 / 4;
  if (remaining < 20) return 1 / 2;
  return 1;
}

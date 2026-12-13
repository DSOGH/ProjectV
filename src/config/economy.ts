// Economy tuning (credits). See RoundStateMachine / Economy for usage.
export const ECONOMY = {
  start: 800,
  cap: 9000,
  win: 3000,
  /** Loss bonus by consecutive-loss streak (1, 2, 3+). */
  lossByStreak: [1900, 2400, 2900] as const,
  kill: 200,
  /** Paid to every member of the attacking team when the charge is planted. */
  plantTeam: 300,
  /** Credits every player is set to at the start of each overtime round. */
  overtime: 5000,
  /** Infinite-credits practice value. */
  infinite: 9000,
} as const;

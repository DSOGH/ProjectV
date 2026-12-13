import { ECONOMY } from '../config/economy';

export type TeamId = 0 | 1;

export interface RoundPayout {
  winner: TeamId;
  winBonus: number;
  lossBonus: number;
}

/** Pure credit bookkeeping. Kept free of game objects so it is trivially testable. */
export class Economy {
  private readonly credits = new Map<number, number>();
  /** Consecutive losses per team (reset on a win). */
  readonly lossStreak: [number, number] = [0, 0];
  infinite = false;

  constructor(private readonly cfg = ECONOMY) {}

  register(id: number): void {
    this.credits.set(id, this.cfg.start);
  }

  get(id: number): number {
    if (this.infinite) return this.cfg.infinite;
    return this.credits.get(id) ?? 0;
  }

  set(id: number, value: number): void {
    this.credits.set(id, Math.max(0, Math.min(this.cfg.cap, value)));
  }

  add(id: number, amount: number): void {
    this.set(id, (this.credits.get(id) ?? 0) + amount);
  }

  canAfford(id: number, cost: number): boolean {
    return this.get(id) >= cost;
  }

  /** Spends credits if affordable. Returns false (and changes nothing) otherwise. */
  spend(id: number, cost: number): boolean {
    if (this.infinite) return true;
    const c = this.credits.get(id) ?? 0;
    if (c < cost) return false;
    this.credits.set(id, c - cost);
    return true;
  }

  /** Undo a purchase within the same buy phase. */
  refund(id: number, cost: number): void {
    if (this.infinite) return;
    this.add(id, cost);
  }

  onKill(killerId: number): void {
    this.add(killerId, this.cfg.kill);
  }

  onPlant(attackerIds: readonly number[]): void {
    for (const id of attackerIds) this.add(id, this.cfg.plantTeam);
  }

  /** Loss bonus for a team given its streak *after* this loss. */
  lossBonusFor(streak: number): number {
    const table = this.cfg.lossByStreak;
    return table[Math.min(Math.max(streak, 1), table.length) - 1];
  }

  onRoundEnd(winner: TeamId, members: readonly [readonly number[], readonly number[]]): RoundPayout {
    const loser: TeamId = winner === 0 ? 1 : 0;
    this.lossStreak[winner] = 0;
    this.lossStreak[loser] += 1;
    const lossBonus = this.lossBonusFor(this.lossStreak[loser]);
    for (const id of members[winner]) this.add(id, this.cfg.win);
    for (const id of members[loser]) this.add(id, lossBonus);
    return { winner, winBonus: this.cfg.win, lossBonus };
  }

  /** Halftime: everyone back to starting credits, streaks cleared. */
  resetForHalf(ids: readonly number[]): void {
    for (const id of ids) this.credits.set(id, this.cfg.start);
    this.lossStreak[0] = 0;
    this.lossStreak[1] = 0;
  }

  /** Overtime rounds: everyone gets a fixed bank. */
  setOvertime(ids: readonly number[]): void {
    for (const id of ids) this.credits.set(id, this.cfg.overtime);
  }
}

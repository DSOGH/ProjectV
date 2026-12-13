import { TIMINGS, type ModeRules } from '../config/timings';
import type { TeamId } from './Economy';

export type Phase = 'BUY' | 'LIVE' | 'PLANTED' | 'END' | 'HALFTIME' | 'MATCH_END';
export type EndReason = 'eliminated' | 'detonated' | 'defused' | 'time';

export interface RoundResult {
  round: number;
  winner: TeamId;
  reason: EndReason;
  attackers: TeamId;
}

export type RoundEvent =
  | { type: 'phase'; phase: Phase; prev: Phase }
  | { type: 'roundStart'; round: number; overtime: boolean }
  | { type: 'roundEnd'; result: RoundResult }
  | { type: 'detonate' }
  | { type: 'sideSwap'; attackers: TeamId }
  | { type: 'halftime' }
  | { type: 'matchEnd'; winner: TeamId };

export interface RoundTimings {
  buy: number;
  round: number;
  charge: number;
  end: number;
  halftime: number;
}

const other = (t: TeamId): TeamId => (t === 0 ? 1 : 0);

/**
 * BUY → LIVE → (PLANTED) → END → (HALFTIME) → BUY … → MATCH_END
 * Pure TS: no game objects, driven by update(dt) and explicit notifications.
 */
export class RoundStateMachine {
  phase: Phase = 'BUY';
  timer: number;
  round = 1;
  readonly score: [number, number] = [0, 0];
  attackers: TeamId;
  overtime = false;
  lastResult: RoundResult | null = null;
  matchWinner: TeamId | null = null;
  readonly history: RoundResult[] = [];

  constructor(
    readonly rules: ModeRules,
    attackersFirst: TeamId = 0,
    readonly t: RoundTimings = TIMINGS,
  ) {
    this.attackers = attackersFirst;
    this.timer = t.buy;
  }

  get defenders(): TeamId {
    return other(this.attackers);
  }

  /** Solo "Ready": end the buy phase now. */
  skipBuy(): void {
    if (this.phase === 'BUY') this.timer = 0;
  }

  update(dt: number): RoundEvent[] {
    const ev: RoundEvent[] = [];
    if (this.phase === 'MATCH_END') return ev;
    this.timer -= dt;
    if (this.timer > 0) return ev;
    switch (this.phase) {
      case 'BUY':
        this.setPhase('LIVE', this.t.round, ev);
        break;
      case 'LIVE':
        this.end(this.defenders, 'time', ev);
        break;
      case 'PLANTED':
        ev.push({ type: 'detonate' });
        this.end(this.attackers, 'detonated', ev);
        break;
      case 'END':
        this.advance(ev);
        break;
      case 'HALFTIME':
        this.swapSides(ev);
        this.startRound(ev);
        break;
    }
    return ev;
  }

  /** Charge planted. Only valid while LIVE. */
  plant(): RoundEvent[] {
    const ev: RoundEvent[] = [];
    if (this.phase === 'LIVE') this.setPhase('PLANTED', this.t.charge, ev);
    return ev;
  }

  defused(): RoundEvent[] {
    const ev: RoundEvent[] = [];
    if (this.phase === 'PLANTED') this.end(this.defenders, 'defused', ev);
    return ev;
  }

  /** A whole team is dead. Attackers wiped after a plant does not end the round. */
  teamEliminated(team: TeamId): RoundEvent[] {
    const ev: RoundEvent[] = [];
    if (this.phase === 'LIVE') this.end(other(team), 'eliminated', ev);
    else if (this.phase === 'PLANTED' && team === this.defenders) this.end(this.attackers, 'eliminated', ev);
    return ev;
  }

  isMatchOver(): TeamId | null {
    const [a, b] = this.score;
    const target = this.rules.winTarget;
    if (this.rules.overtime && a >= target - 1 && b >= target - 1) {
      if (Math.abs(a - b) >= 2) return a > b ? 0 : 1;
      return null;
    }
    if (a >= target) return 0;
    if (b >= target) return 1;
    return null;
  }

  private setPhase(p: Phase, timer: number, ev: RoundEvent[]): void {
    const prev = this.phase;
    this.phase = p;
    this.timer = timer;
    ev.push({ type: 'phase', phase: p, prev });
  }

  private end(winner: TeamId, reason: EndReason, ev: RoundEvent[]): void {
    const result: RoundResult = { round: this.round, winner, reason, attackers: this.attackers };
    this.score[winner] += 1;
    this.lastResult = result;
    this.history.push(result);
    this.setPhase('END', this.t.end, ev);
    ev.push({ type: 'roundEnd', result });
  }

  private advance(ev: RoundEvent[]): void {
    const winner = this.isMatchOver();
    if (winner !== null) {
      this.matchWinner = winner;
      this.setPhase('MATCH_END', 0, ev);
      ev.push({ type: 'matchEnd', winner });
      return;
    }
    const target = this.rules.winTarget;
    const enteringOT = this.rules.overtime && this.score[0] >= target - 1 && this.score[1] >= target - 1;
    if (this.round === this.rules.swapAfter) {
      this.round += 1;
      this.overtime = enteringOT;
      this.setPhase('HALFTIME', this.t.halftime, ev);
      ev.push({ type: 'halftime' });
      return;
    }
    if (enteringOT && this.overtime) {
      // Overtime: sides alternate every round.
      this.round += 1;
      this.swapSides(ev);
      this.startRound(ev);
      return;
    }
    this.round += 1;
    this.overtime = enteringOT;
    this.startRound(ev);
  }

  private swapSides(ev: RoundEvent[]): void {
    this.attackers = other(this.attackers);
    ev.push({ type: 'sideSwap', attackers: this.attackers });
  }

  private startRound(ev: RoundEvent[]): void {
    this.setPhase('BUY', this.t.buy, ev);
    ev.push({ type: 'roundStart', round: this.round, overtime: this.overtime });
  }
}

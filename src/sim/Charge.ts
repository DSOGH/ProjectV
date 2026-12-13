import { TIMINGS, chargeBeepInterval } from '../config/timings';

export type ChargeEvent =
  | { type: 'plantStage'; stage: 1 | 2 }
  | { type: 'planted' }
  | { type: 'defuseCheckpoint' }
  | { type: 'defused' }
  | { type: 'beep'; remaining: number }
  | { type: 'detonate' };

export interface ChargeTimings {
  plant: number;
  defuse: number;
  defuseCheckpoint: number;
  charge: number;
}

/**
 * Plant / defuse / countdown logic for the charge. Pure: the caller decides who is holding
 * the action and whether they are allowed to (in site, standing still, etc.).
 */
export class ChargeSim {
  planted = false;
  defused = false;
  detonated = false;
  plantProgress = 0;
  defuseProgress = 0;
  checkpointReached = false;
  timer = 0;
  private beepAcc = 0;

  constructor(readonly t: ChargeTimings = TIMINGS) {}

  reset(): void {
    this.planted = false;
    this.defused = false;
    this.detonated = false;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.checkpointReached = false;
    this.timer = 0;
    this.beepAcc = 0;
  }

  /** Advance planting while `holding`; releasing resets progress to zero. */
  tickPlant(holding: boolean, dt: number, out: ChargeEvent[]): void {
    if (this.planted) return;
    if (!holding) {
      this.plantProgress = 0;
      return;
    }
    const before = this.plantProgress;
    if (before === 0) out.push({ type: 'plantStage', stage: 1 });
    this.plantProgress = Math.min(this.t.plant, before + dt);
    const half = this.t.plant / 2;
    if (before < half && this.plantProgress >= half) out.push({ type: 'plantStage', stage: 2 });
    if (this.plantProgress >= this.t.plant) {
      this.planted = true;
      this.timer = this.t.charge;
      this.beepAcc = 0;
      out.push({ type: 'planted' });
    }
  }

  /** Advance defusing while `holding`; releasing falls back to the checkpoint if reached. */
  tickDefuse(holding: boolean, dt: number, out: ChargeEvent[]): void {
    if (!this.planted || this.defused || this.detonated) return;
    if (!holding) {
      this.defuseProgress = this.checkpointReached ? this.t.defuseCheckpoint : 0;
      return;
    }
    const before = this.defuseProgress;
    this.defuseProgress = Math.min(this.t.defuse, before + dt);
    if (!this.checkpointReached && this.defuseProgress >= this.t.defuseCheckpoint) {
      this.checkpointReached = true;
      out.push({ type: 'defuseCheckpoint' });
    }
    if (this.defuseProgress >= this.t.defuse) {
      this.defused = true;
      out.push({ type: 'defused' });
    }
  }

  /** Countdown while planted: beeps accelerate 1 → 2 → 4 → 8 Hz. */
  tickTimer(dt: number, out: ChargeEvent[]): void {
    if (!this.planted || this.defused || this.detonated) return;
    this.timer -= dt;
    this.beepAcc += dt;
    const interval = chargeBeepInterval(Math.max(0, this.timer));
    if (this.beepAcc >= interval) {
      this.beepAcc = 0;
      out.push({ type: 'beep', remaining: this.timer });
    }
    if (this.timer <= 0) {
      this.timer = 0;
      this.detonated = true;
      out.push({ type: 'detonate' });
    }
  }
}

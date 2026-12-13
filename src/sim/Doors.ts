import { TIMINGS } from '../config/timings';
import type { DoorDef } from '../config/maps/types';
import type { Solid } from './Collision';

export interface DoorState {
  def: DoorDef;
  solid: Solid;
  closed: boolean;
  /** Seconds until the door reopens. */
  timer: number;
  /** Seconds until the switch can be used again. */
  cooldown: number;
  /** 0 = open, 1 = shut (visual). */
  anim: number;
}

export type DoorEvent = { type: 'door'; id: string; closed: boolean; x: number; y: number; z: number };

/** Site doors: a wall switch shuts the door for 10 s, then it reopens with a cooldown. */
export class Doors {
  readonly list: DoorState[];

  constructor(defs: DoorDef[], solids: Solid[]) {
    this.list = defs.map((def) => {
      const solid = solids.find((s) => s.tag === def.id);
      if (!solid) throw new Error(`door solid missing for ${def.id}`);
      return { def, solid, closed: false, timer: 0, cooldown: 0, anim: 0 };
    });
  }

  reset(): void {
    for (const d of this.list) {
      d.closed = false;
      d.timer = 0;
      d.cooldown = 0;
      d.anim = 0;
      d.solid.enabled = false;
    }
  }

  closedIds(out: Set<string>): Set<string> {
    out.clear();
    for (const d of this.list) if (d.closed) out.add(d.def.id);
    return out;
  }

  /** Switch within reach of a point, if usable. */
  switchNear(x: number, y: number, z: number, reach = 1.9): DoorState | null {
    for (const d of this.list) {
      for (const s of d.def.switches) {
        if (Math.hypot(s[0] - x, s[1] - y, s[2] - z) <= reach) return d;
      }
    }
    return null;
  }

  canUse(d: DoorState): boolean {
    return !d.closed && d.cooldown <= 0;
  }

  activate(d: DoorState, out: DoorEvent[]): boolean {
    if (!this.canUse(d)) return false;
    d.closed = true;
    d.timer = TIMINGS.doorClosed;
    d.solid.enabled = true;
    out.push(this.event(d));
    return true;
  }

  update(dt: number, out: DoorEvent[]): void {
    for (const d of this.list) {
      d.anim += ((d.closed ? 1 : 0) - d.anim) * Math.min(1, dt * 6);
      if (d.closed) {
        d.timer -= dt;
        if (d.timer <= 0) {
          d.closed = false;
          d.solid.enabled = false;
          d.cooldown = TIMINGS.doorCooldown;
          out.push(this.event(d));
        }
      } else if (d.cooldown > 0) d.cooldown -= dt;
    }
  }

  private event(d: DoorState): DoorEvent {
    const s = d.solid;
    return { type: 'door', id: d.def.id, closed: d.closed, x: (s.minX + s.maxX) / 2, y: 2, z: (s.minZ + s.maxZ) / 2 };
  }
}

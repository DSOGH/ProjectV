import { DIFFICULTIES, type BotProfile, type Difficulty } from '../config/bots';
import type { HoldPoint, P3, SiteId } from '../config/maps/types';
import { WEAPONS, type WeaponId } from '../config/weapons';
import type { Actor } from '../sim/Actor';
import type { TeamId } from '../sim/Economy';
import type { Match } from '../sim/Match';
import type { RoundResult } from '../sim/RoundStateMachine';
import { DEG, anglesFromDir, wrapAngle, type V3 } from '../sim/math';
import type { NavNode } from './NavGraph';

const p3 = (p: P3): V3 => ({ x: p[0], y: p[1], z: p[2] });

/** Per-bot brain: objective waypoints from the team plan + perception, aiming and firing. */
class BotBrain {
  waypoints: V3[] = [];
  hold: HoldPoint | null = null;
  path: NavNode[] | null = null;
  pathIdx = 0;
  repath = 0;
  stuck = 0;
  lastX = 0;
  lastZ = 0;
  target: Actor | null = null;
  seenFor = 0;
  aimErrYaw = 0;
  aimErrPitch = 0;
  headAim = false;
  burstCount = 0;
  burstPause = 0;
  thinkT = 0;
  lookAt: V3 | null = null;
  alertDir: number | null = null;
  alertT = 0;
  wantsUse = false;
  strafe = 0;
  strafeT = 0;

  constructor(readonly a: Actor, readonly match: Match, readonly prof: BotProfile) {}

  reset(): void {
    this.waypoints = [];
    this.hold = null;
    this.path = null;
    this.target = null;
    this.wantsUse = false;
    this.lookAt = null;
    this.alertDir = null;
  }

  setRoute(points: V3[], hold: HoldPoint | null): void {
    this.waypoints = points.slice();
    this.hold = hold;
    this.path = null;
  }

  private goal(): V3 | null {
    if (this.waypoints.length) return this.waypoints[0];
    return this.hold ? p3(this.hold.p) : null;
  }

  update(dt: number): void {
    const a = this.a;
    const m = this.match;
    const inp = a.input;
    inp.moveF = 0;
    inp.moveR = 0;
    inp.fire = false;
    inp.use = false;
    inp.walk = false;
    inp.crouch = false;
    if (!a.alive) return;
    if (a.weapon.def.fireMode === 'melee' || (a.slot === 'secondary' && a.weapons.primary)) inp.slot = a.bestSlot();

    // Perception at ~7 Hz.
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.14;
      let best: Actor | null = null;
      let bestD = Infinity;
      for (const e of m.actors) {
        if (!e.alive || e.team === a.team) continue;
        const d = Math.hypot(e.body.x - a.body.x, e.body.z - a.body.z);
        if (d < bestD && m.canSee(a, e, 1.15)) {
          best = e;
          bestD = d;
        }
      }
      if (best !== this.target) {
        this.target = best;
        this.seenFor = 0;
        if (best) {
          const scale = Math.min(1.5, 0.5 + bestD / 25);
          this.aimErrYaw = (Math.random() * 2 - 1) * this.prof.aimError * scale * DEG;
          this.aimErrPitch = (Math.random() * 2 - 1) * this.prof.aimError * 0.6 * scale * DEG;
          this.headAim = Math.random() < this.prof.headChance;
        }
      }
      // Hearing: turn toward nearby running footsteps / gunfire.
      if (!this.target) {
        for (let i = m.noises.length - 1; i >= 0; i--) {
          const n = m.noises[i];
          if (m.time - n.t > 0.5) break;
          if (n.team === a.team) continue;
          if (Math.hypot(n.x - a.body.x, n.z - a.body.z) < n.radius) {
            this.alert(n.x, n.z);
            break;
          }
        }
      }
    }

    let wantYaw = a.yaw;
    let wantPitch = 0;
    let moving = true;
    if (this.target && this.target.alive) {
      const t = this.target;
      this.seenFor += dt;
      const decay = Math.max(0, 1 - this.seenFor / this.prof.settle);
      const ty = t.body.y + (this.headAim ? t.height - 0.16 : t.height * 0.62);
      const dir = { x: t.body.x - a.body.x, y: ty - a.eyeY, z: t.body.z - a.body.z };
      const ang = anglesFromDir(dir);
      const jit = this.prof.jitter * DEG;
      wantYaw = ang.yaw + this.aimErrYaw * decay + (Math.random() - 0.5) * jit;
      wantPitch = ang.pitch + this.aimErrPitch * decay + (Math.random() - 0.5) * jit;
      const dist = Math.hypot(dir.x, dir.z);
      const err = Math.abs(wrapAngle(wantYaw - a.yaw)) + Math.abs(wantPitch - a.pitch);
      const tol = Math.max(1.2 * DEG, Math.atan2(0.3, dist));
      if (this.seenFor >= this.prof.reaction && err < tol * 2.5) {
        if (this.burstPause > 0) this.burstPause -= dt;
        else {
          const def = a.weapon.def;
          if (def.fireMode === 'auto') {
            inp.fire = true;
            if (m.time - a.lastShot < 0.02) this.burstCount++;
            const len = dist > 20 ? 2 : this.prof.burst;
            if (this.burstCount >= len) {
              this.burstCount = 0;
              this.burstPause = 0.22 + Math.random() * 0.15;
            }
          } else inp.fire = !a.prevFire;
        }
        if (Math.random() < this.prof.counterStrafe) moving = false;
        if (a.weapon.ammo === 0) inp.reload = true;
      }
      if (moving) {
        // Strafe while fighting.
        this.strafeT -= dt;
        if (this.strafeT <= 0) {
          this.strafeT = 0.4 + Math.random() * 0.6;
          this.strafe = Math.random() < 0.5 ? -1 : 1;
        }
        inp.moveR = this.strafe;
      }
      moving = false;
    } else {
      this.target = null;
      this.burstCount = 0;
      if (a.weapon.ammo < a.weapon.def.mag * 0.4 && a.weapon.def.mag > 0) inp.reload = true;
    }

    // Navigation
    if (moving) {
      const g = this.goal();
      const atGoal = g && Math.hypot(g.x - a.body.x, g.z - a.body.z) < 1.0 && Math.abs(g.y - a.body.y) < 1.2;
      if (g && atGoal && this.waypoints.length) {
        this.waypoints.shift();
        this.path = null;
      }
      if (g && !atGoal) {
        this.repath -= dt;
        if (!this.path || this.repath <= 0) {
          this.path = m.nav.findPath({ x: a.body.x, y: a.body.y, z: a.body.z }, g, m.closedDoorIds());
          this.pathIdx = 0;
          this.repath = 3;
        }
        const path = this.path;
        if (path) {
          while (this.pathIdx < path.length - 1) {
            const n = path[this.pathIdx];
            if (Math.hypot(n.x - a.body.x, n.z - a.body.z) < 0.7 && Math.abs(n.y - a.body.y) < 1.2) this.pathIdx++;
            else break;
          }
          const n = path[Math.min(this.pathIdx, path.length - 1)];
          const look = path[Math.min(this.pathIdx + 3, path.length - 1)];
          const dx = n.x - a.body.x;
          const dz = n.z - a.body.z;
          const travelYaw = Math.atan2(-dx, -dz);
          const ly = Math.atan2(-(look.x - a.body.x), -(look.z - a.body.z));
          wantYaw = this.alertT > 0 && this.alertDir !== null ? this.alertDir : Math.hypot(look.x - a.body.x, look.z - a.body.z) > 0.5 ? ly : a.yaw;
          const rel = wrapAngle(travelYaw - a.yaw);
          inp.moveF = Math.cos(rel);
          inp.moveR = -Math.sin(rel);
          // Stuck detection
          this.stuck += dt;
          if (this.stuck > 1.2) {
            if (Math.hypot(a.body.x - this.lastX, a.body.z - this.lastZ) < 0.5) {
              inp.jump = true;
              this.path = null;
            }
            this.stuck = 0;
            this.lastX = a.body.x;
            this.lastZ = a.body.z;
          }
        }
      } else if (this.hold) {
        const l = this.lookAt ?? p3(this.hold.look);
        wantYaw = this.alertT > 0 && this.alertDir !== null ? this.alertDir : Math.atan2(-(l.x - a.body.x), -(l.z - a.body.z));
        inp.crouch = this.prof.placement > 0.6 && Math.random() < 0.002 ? !inp.crouch : inp.crouch;
      } else if (this.alertT > 0 && this.alertDir !== null) wantYaw = this.alertDir;
      if (this.wantsUse && (atGoal || !g)) inp.use = true;
    }
    this.alertT -= dt;

    // Smooth turning with a speed cap.
    const maxTurn = this.prof.turnSpeed * DEG * dt;
    const dy = wrapAngle(wantYaw - a.yaw);
    inp.yaw = a.yaw + Math.max(-maxTurn, Math.min(maxTurn, dy));
    const dp = wantPitch - a.pitch;
    inp.pitch = a.pitch + Math.max(-maxTurn, Math.min(maxTurn, dp));
  }

  alert(x: number, z: number): void {
    this.alertDir = Math.atan2(-(x - this.a.body.x), -(z - this.a.body.z));
    this.alertT = 1.5;
  }
}

/** Team plans (site choice, roles, rotations, retakes), bot buying, and the per-bot brains. */
export class AIDirector {
  readonly prof: BotProfile;
  readonly brains: BotBrain[] = [];
  targetSite: SiteId = 'A';
  private buyTimer = 0;
  private bought = false;

  constructor(readonly match: Match, difficulty: Difficulty) {
    this.prof = DIFFICULTIES[difficulty];
    for (const a of match.actors) if (a.isBot) this.brains.push(new BotBrain(a, match, this.prof));
  }

  private brainOf(a: Actor): BotBrain | undefined {
    return this.brains.find((b) => b.a === a);
  }

  private sites(): SiteId[] {
    return this.match.opts.map.sites.map((s) => s.id);
  }

  onRoundSetup(): void {
    const m = this.match;
    const st = m.opts.map.strategy;
    const sites = this.sites();
    this.targetSite = sites[m.rng.int(sites.length)];
    this.buyTimer = 1 + m.rng.next() * 2;
    this.bought = false;
    for (const b of this.brains) b.reset();
    const atk = m.rsm.attackers;
    let ai = 0;
    let di = 0;
    for (const b of this.brains) {
      const a = b.a;
      if (a.team === atk) {
        const routes = st.staging[this.targetSite] ?? [];
        const route = routes.length ? routes[ai % routes.length] : [];
        const entry = st.entry[this.targetSite] ?? [];
        const pts = [...route.map(p3), p3(entry[ai % Math.max(1, entry.length)] ?? m.opts.map.sites[0].plant[0])];
        b.setRoute(pts, null);
        ai++;
      } else {
        const order: Array<HoldPoint> = [];
        for (const s of sites) order.push(...(st.defend[s] ?? []).slice(0, 2));
        order.push(...st.mid);
        b.setRoute([], order[di % order.length]);
        di++;
      }
    }
    this.assignCarrier();
  }

  private assignCarrier(): void {
    const m = this.match;
    const carrier = m.charge.carrier >= 0 ? m.actors[m.charge.carrier] : null;
    const site = m.opts.map.sites.find((s) => s.id === this.targetSite) ?? m.opts.map.sites[0];
    if (carrier && carrier.isBot) {
      const b = this.brainOf(carrier);
      if (b) {
        const route = b.waypoints.slice(0, -1);
        b.setRoute([...route, p3(site.plant[m.rng.int(site.plant.length)])], null);
        b.wantsUse = true;
      }
    }
  }

  private botBuy(): void {
    const m = this.match;
    for (const b of this.brains) {
      const a = b.a;
      const credits = m.economy.get(a.id);
      const teamAvg = m.teamMembers(a.team).reduce((s, x) => s + m.economy.get(x.id), 0) / 5;
      const firstRound = m.rsm.round === 1 || m.rsm.round === m.rsm.rules.swapAfter + 1;
      if (firstRound) {
        if (credits >= 400 && a.shield < 25) m.buy(a, 'light');
        continue;
      }
      if (!a.weapons.primary) {
        let pick: WeaponId | null = null;
        if (credits >= 3900 || (teamAvg >= 3900 && credits >= 2900)) pick = m.rng.chance(0.08) && credits >= 5700 ? 'longbow' : m.rng.chance(0.5) ? 'halcyon' : 'ironclad';
        else if (teamAvg < 2400 && credits < 3900 && m.rng.chance(0.6)) pick = null; // eco
        else if (credits >= 2050) pick = credits >= 2250 && m.rng.chance(0.3) ? 'warden' : 'mastiff';
        else if (credits >= 1600) pick = 'wraith';
        else if (credits >= 1100) pick = 'hornet';
        if (pick) m.buy(a, pick);
      }
      const left = m.economy.get(a.id);
      if (a.shield < 50 && left >= 1000 && a.weapons.primary) m.buy(a, 'heavy');
      else if (a.shield < 25 && m.economy.get(a.id) >= 400) m.buy(a, 'light');
      if (!a.weapons.primary && m.economy.get(a.id) >= 800 && a.weapons.secondary?.def.id === 'pike' && m.rng.chance(0.5)) m.buy(a, 'marshal');
      if (a.weapons.primary) a.slot = 'primary';
      void WEAPONS;
    }
  }

  update(dt: number): void {
    const m = this.match;
    if (m.rsm.phase === 'BUY') {
      if (!this.bought) {
        this.buyTimer -= dt;
        if (this.buyTimer <= 0) {
          this.bought = true;
          this.botBuy();
        }
      }
      for (const b of this.brains) {
        const inp = b.a.input;
        inp.moveF = inp.moveR = 0;
        inp.fire = false;
      }
      return;
    }
    // Dropped charge: nearest living attacker bot fetches it.
    if (m.charge.dropped && m.rsm.phase === 'LIVE') {
      const d = m.charge.dropped;
      let best: BotBrain | null = null;
      let bd = Infinity;
      for (const b of this.brains) {
        if (!b.a.alive || b.a.team !== m.rsm.attackers) continue;
        const dist = Math.hypot(b.a.body.x - d.x, b.a.body.z - d.z);
        if (dist < bd) {
          bd = dist;
          best = b;
        }
      }
      if (best && (best.waypoints.length === 0 || best.waypoints[0] !== d)) best.setRoute([d], null);
    }
    // A bot that just picked up the charge heads for the site.
    const carrier = m.charge.carrier >= 0 ? m.actors[m.charge.carrier] : null;
    if (carrier && carrier.isBot) {
      const b = this.brainOf(carrier);
      if (b && !b.wantsUse) {
        const site = m.opts.map.sites.find((s) => s.id === this.targetSite) ?? m.opts.map.sites[0];
        b.setRoute([p3(site.plant[0])], null);
        b.wantsUse = true;
      }
    }
    // Late round: attackers stop waiting and push.
    for (const b of this.brains) b.update(dt);
  }

  onPlanted(): void {
    const m = this.match;
    const site = m.charge.site ?? 'A';
    const st = m.opts.map.strategy;
    const holds = st.postPlant[site] ?? [];
    const p = m.charge.planted;
    let ai = 0;
    let di = 0;
    for (const b of this.brains) {
      b.wantsUse = false;
      if (!b.a.alive) continue;
      if (b.a.team === m.rsm.attackers) {
        b.setRoute([], holds[ai++ % Math.max(1, holds.length)] ?? null);
      } else if (p) {
        // Retake: everyone collapses on the charge; the first one there defuses.
        const route = (st.staging[site] ?? [])[0] ?? [];
        b.setRoute(di === 0 ? [p] : [...route.slice(-1).map(p3), p], null);
        b.wantsUse = true;
        di++;
      }
    }
  }

  onDamaged(victim: Actor, attacker: Actor): void {
    const b = this.brainOf(victim);
    if (b && !b.target) b.alert(attacker.body.x, attacker.body.z);
  }

  onKill(victim: Actor, killer: Actor | null): void {
    // Teammates of the victim look toward the killer.
    if (!killer) return;
    for (const b of this.brains) {
      if (b.a.team === victim.team && b.a.alive && Math.hypot(b.a.body.x - victim.body.x, b.a.body.z - victim.body.z) < 25) b.alert(killer.body.x, killer.body.z);
    }
  }

  onRoundEnd(_r: RoundResult): void {
    for (const b of this.brains) b.wantsUse = false;
  }

  teamOf(team: TeamId): BotBrain[] {
    return this.brains.filter((b) => b.a.team === team);
  }
}

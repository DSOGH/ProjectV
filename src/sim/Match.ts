import { ECONOMY } from '../config/economy';
import { MODES, TIMINGS, type MatchMode } from '../config/timings';
import { SHIELDS, WEAPONS, MELEE_HEAVY_DAMAGE, type WeaponId } from '../config/weapons';
import type { Difficulty } from '../config/bots';
import { BOT_NAMES } from '../config/bots';
import type { MapDef, SiteDef, SiteId } from '../config/maps/types';
import { NavGraph } from '../ai/NavGraph';
import { AIDirector } from '../ai/TeamStrategy';
import { Actor, makeWeapon, type WeaponInstance } from './Actor';
import { lineOfSight, newTrace, traceShot } from './Ballistics';
import { ChargeSim, type ChargeEvent } from './Charge';
import { applyDamage, damageFor, type HitZone } from './Damage';
import { Doors, type DoorEvent } from './Doors';
import { Economy, type TeamId } from './Economy';
import { compileMap, type CompiledMap } from './MapCompile';
import { Rng, dirFromAngles, v3, type V3 } from './math';
import { applyTag, stepMovement, type MoveEvents } from './Movement';
import { MOVE } from '../config/movement';
import { RoundStateMachine, type RoundEvent, type RoundResult } from './RoundStateMachine';
import { applySpread } from './Spread';
import { updateWeapon, type FireRequest, type WeaponEvents } from './Weapons';

export type BuyItem = WeaponId | 'light' | 'heavy';

export type RoundBanner = 'CLUTCH' | 'ACE' | 'FLAWLESS' | 'THRIFTY' | 'CORE DETONATED' | 'CORE DEFUSED' | 'ELIMINATED' | 'TIME EXPIRED';

export type MatchEvent =
  | { type: 'shot'; actor: number; weapon: WeaponId; ox: number; oy: number; oz: number; ex: number; ey: number; ez: number; tracer: boolean }
  | { type: 'impact'; x: number; y: number; z: number; nx: number; ny: number; nz: number; mat: string }
  | { type: 'hit'; attacker: number; victim: number; zone: HitZone; damage: number; killed: boolean; x: number; y: number; z: number; wallbang: boolean }
  | { type: 'kill'; killer: number; victim: number; weapon: WeaponId | 'detonation'; headshot: boolean; wallbang: boolean; killerRoundKills: number }
  | { type: 'melee'; actor: number; heavy: boolean; hit: boolean }
  | { type: 'footstep'; actor: number; x: number; y: number; z: number; surface: string }
  | { type: 'jump'; actor: number }
  | { type: 'land'; actor: number; impact: number }
  | { type: 'equip'; actor: number; weapon: WeaponId }
  | { type: 'reload'; actor: number; weapon: WeaponId; empty: boolean }
  | { type: 'dryfire'; actor: number }
  | { type: 'zoom'; actor: number; level: number }
  | { type: 'plantStart'; actor: number }
  | { type: 'plantStage'; actor: number; stage: 1 | 2 }
  | { type: 'planted'; actor: number; site: SiteId; x: number; y: number; z: number }
  | { type: 'defuseStart'; actor: number }
  | { type: 'defuseCheckpoint'; actor: number }
  | { type: 'defused'; actor: number }
  | { type: 'chargeBeep'; remaining: number }
  | { type: 'detonate'; x: number; y: number; z: number }
  | { type: 'chargeDropped'; x: number; y: number; z: number }
  | { type: 'chargePickup'; actor: number }
  | DoorEvent
  | { type: 'round'; ev: RoundEvent }
  | { type: 'roundEnd'; result: RoundResult; won: boolean; banners: RoundBanner[]; mvp: number }
  | { type: 'buy'; actor: number; item: BuyItem; sold: boolean }
  | { type: 'barriers'; up: boolean };

export interface MatchOptions {
  map: MapDef;
  mode: MatchMode;
  difficulty: Difficulty;
  infiniteCredits: boolean;
  infiniteAmmo: boolean;
  playerName: string;
  /** When false, slot 0 is a bot too (headless simulations). */
  withPlayer: boolean;
  seed: number;
  playerStartsAttack: boolean;
}

export interface ChargeState {
  carrier: number;
  dropped: V3 | null;
  planted: V3 | null;
  site: SiteId | null;
  planter: number;
  defuser: number;
  planting: number;
}

export interface Noise {
  x: number;
  y: number;
  z: number;
  t: number;
  team: TeamId;
  actor: number;
  radius: number;
}

const trace = newTrace();
const dirTmp = v3();
const spreadTmp = v3();

export class Match {
  readonly map: CompiledMap;
  readonly nav: NavGraph;
  readonly actors: Actor[] = [];
  readonly player: Actor | null;
  readonly rsm: RoundStateMachine;
  readonly economy = new Economy();
  readonly chargeSim = new ChargeSim();
  readonly doors: Doors;
  readonly charge: ChargeState = { carrier: -1, dropped: null, planted: null, site: null, planter: -1, defuser: -1, planting: -1 };
  readonly ai: AIDirector;
  readonly rng: Rng;
  readonly noises: Noise[] = [];
  /** Enemy ids each team can currently see. */
  readonly visibleTo: [Set<number>, Set<number>] = [new Set(), new Set()];
  time = 0;
  events: MatchEvent[] = [];
  private clutch: { actor: number; team: TeamId } | null = null;
  private visTimer = 0;
  private readonly chargeEv: ChargeEvent[] = [];
  private readonly doorEv: DoorEvent[] = [];
  private readonly closedDoors = new Set<string>();
  private firstBlood = false;

  constructor(readonly opts: MatchOptions) {
    this.rng = new Rng(opts.seed);
    this.map = compileMap(opts.map);
    this.nav = new NavGraph(this.map);
    this.doors = new Doors(opts.map.doors, this.map.doors);
    const attackersFirst: TeamId = opts.playerStartsAttack ? 0 : 1;
    this.rsm = new RoundStateMachine(MODES[opts.mode], attackersFirst, TIMINGS);
    this.economy.infinite = opts.infiniteCredits;
    const names = [...BOT_NAMES];
    for (let i = names.length - 1; i > 0; i--) {
      const j = this.rng.int(i + 1);
      [names[i], names[j]] = [names[j], names[i]];
    }
    for (let i = 0; i < 10; i++) {
      const team: TeamId = i < 5 ? 0 : 1;
      const isPlayer = i === 0 && opts.withPlayer;
      const a = new Actor(i, isPlayer ? opts.playerName : names[i], team, !isPlayer);
      this.actors.push(a);
      this.economy.register(a.id);
    }
    this.player = opts.withPlayer ? this.actors[0] : null;
    this.ai = new AIDirector(this, opts.difficulty);
    this.setupRound(true);
  }

  // ---------------------------------------------------------------- helpers

  emit(e: MatchEvent): void {
    this.events.push(e);
  }

  drainEvents(): MatchEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  sideOf(team: TeamId): 'atk' | 'def' {
    return team === this.rsm.attackers ? 'atk' : 'def';
  }

  teamMembers(team: TeamId): Actor[] {
    return this.actors.filter((a) => a.team === team);
  }

  aliveCount(team: TeamId): number {
    let n = 0;
    for (const a of this.actors) if (a.team === team && a.alive) n++;
    return n;
  }

  siteAt(x: number, y: number, z: number): SiteDef | null {
    for (const s of this.opts.map.sites) {
      if (x >= s.min[0] && x <= s.max[0] && y >= s.min[1] && y <= s.max[1] && z >= s.min[2] && z <= s.max[2]) return s;
    }
    return null;
  }

  closedDoorIds(): Set<string> {
    return this.doors.closedIds(this.closedDoors);
  }

  get frozen(): boolean {
    return this.rsm.phase === 'MATCH_END' || this.rsm.phase === 'HALFTIME';
  }

  canBuy(): boolean {
    return this.rsm.phase === 'BUY';
  }

  /** Whether an actor may plant right now (carrier in site, on ground). */
  canPlant(a: Actor): boolean {
    return (
      this.rsm.phase === 'LIVE' && a.alive && a.hasCharge && a.body.onGround &&
      this.siteAt(a.body.x, a.body.y + 0.1, a.body.z) !== null
    );
  }

  canDefuse(a: Actor): boolean {
    const p = this.charge.planted;
    if (this.rsm.phase !== 'PLANTED' || !p || !a.alive || a.team !== this.rsm.defenders || !a.body.onGround) return false;
    return Math.hypot(a.body.x - p.x, a.body.y - p.y, a.body.z - p.z) <= 1.8;
  }

  // ---------------------------------------------------------------- rounds

  private spawnActor(a: Actor, slot: number): void {
    const side = this.sideOf(a.team);
    const sp = side === 'atk' ? this.opts.map.spawns.atk : this.opts.map.spawns.def;
    const fx = (slot - 2) / 2;
    const fz = slot % 2 === 0 ? -0.5 : 0.5;
    a.body.x = sp.center[0] + fx * sp.half[0] * 0.9;
    a.body.z = sp.center[2] + fz * sp.half[1];
    a.body.y = sp.center[1] + 0.02;
    a.body.vx = a.body.vy = a.body.vz = 0;
    a.body.onGround = true;
    a.yaw = sp.yaw;
    a.pitch = 0;
    a.input.yaw = sp.yaw;
    a.input.pitch = 0;
    a.crouchT = 0;
    a.savePrev();
  }

  private resetLoadout(a: Actor): void {
    a.weapons.primary = null;
    a.weapons.secondary = makeWeapon('pike');
    a.weapons.melee = makeWeapon('blade');
    a.shield = 0;
  }

  private setupRound(first: boolean): void {
    this.chargeSim.reset();
    this.charge.carrier = -1;
    this.charge.dropped = null;
    this.charge.planted = null;
    this.charge.site = null;
    this.charge.planter = -1;
    this.charge.defuser = -1;
    this.charge.planting = -1;
    this.clutch = null;
    this.firstBlood = false;
    this.noises.length = 0;
    this.doors.reset();
    for (const s of this.map.barriers) s.enabled = true;
    this.emit({ type: 'barriers', up: true });
    const slots: [number, number] = [0, 0];
    for (const a of this.actors) {
      if (first || !a.alive) this.resetLoadout(a);
      for (const w of [a.weapons.primary, a.weapons.secondary]) if (w) {
        w.ammo = w.def.mag;
        w.reserve = w.def.reserve;
      }
      a.alive = true;
      a.health = 100;
      a.hasCharge = false;
      a.resetRound();
      a.resetWeaponState();
      a.slot = a.bestSlot();
      this.spawnActor(a, slots[a.team]++);
    }
    const attackers = this.actors.filter((a) => a.team === this.rsm.attackers);
    const carrier = this.rng.pick(attackers);
    carrier.hasCharge = true;
    this.charge.carrier = carrier.id;
    this.ai.onRoundSetup();
  }

  private handleRoundEvents(evs: RoundEvent[]): void {
    for (const ev of evs) {
      this.emit({ type: 'round', ev });
      switch (ev.type) {
        case 'phase':
          if (ev.phase === 'LIVE') {
            for (const s of this.map.barriers) s.enabled = false;
            this.emit({ type: 'barriers', up: false });
            for (const a of this.actors) a.loadoutValue = a.computeLoadoutValue(a.shield >= 50 ? SHIELDS.heavy.cost : a.shield > 0 ? SHIELDS.light.cost : 0);
          }
          break;
        case 'detonate':
          this.detonate();
          break;
        case 'roundEnd':
          this.onRoundEnd(ev.result);
          break;
        case 'sideSwap':
          for (const a of this.actors) {
            this.resetLoadout(a);
            a.alive = false;
          }
          if (this.rsm.overtime) this.economy.setOvertime(this.actors.map((a) => a.id));
          else this.economy.resetForHalf(this.actors.map((a) => a.id));
          break;
        case 'roundStart':
          if (ev.overtime) this.economy.setOvertime(this.actors.map((a) => a.id));
          this.setupRound(false);
          break;
        case 'halftime':
        case 'matchEnd':
          break;
      }
    }
  }

  private onRoundEnd(result: RoundResult): void {
    const members: [number[], number[]] = [[], []];
    for (const a of this.actors) members[a.team].push(a.id);
    this.economy.onRoundEnd(result.winner, members);
    this.ai.onRoundEnd(result);
    const playerTeam: TeamId = this.player?.team ?? 0;
    const won = result.winner === playerTeam;
    const banners: RoundBanner[] = [];
    const winners = this.actors.filter((a) => a.team === result.winner);
    const losers = this.actors.filter((a) => a.team !== result.winner);
    if (winners.some((a) => a.roundKills >= 5)) banners.push('ACE');
    if (this.clutch && this.clutch.team === result.winner) banners.push('CLUTCH');
    if (winners.every((a) => a.alive)) banners.push('FLAWLESS');
    const wv = winners.reduce((s, a) => s + a.loadoutValue, 0);
    const lv = losers.reduce((s, a) => s + a.loadoutValue, 0);
    if (lv - wv >= 2500 && wv * 1.6 < lv) banners.push('THRIFTY');
    banners.push(
      result.reason === 'detonated' ? 'CORE DETONATED' : result.reason === 'defused' ? 'CORE DEFUSED' : result.reason === 'eliminated' ? 'ELIMINATED' : 'TIME EXPIRED',
    );
    let mvp = winners[0].id;
    let best = -1;
    for (const a of winners) {
      let dmg = 0;
      for (const t of a.dealt.values()) dmg += t.damage;
      const score = a.roundKills * 200 + dmg;
      if (score > best) {
        best = score;
        mvp = a.id;
      }
    }
    for (const a of winners) a.stats.score += 50;
    this.emit({ type: 'roundEnd', result, won, banners, mvp });
  }

  private detonate(): void {
    const p = this.charge.planted;
    if (!p) return;
    this.emit({ type: 'detonate', x: p.x, y: p.y, z: p.z });
    for (const a of this.actors) {
      if (!a.alive) continue;
      if (Math.hypot(a.body.x - p.x, a.body.y - p.y, a.body.z - p.z) <= TIMINGS.detonationRadius) {
        a.health = 0;
        this.kill(a, null, 'detonation', false, false);
      }
    }
  }

  // ---------------------------------------------------------------- buying

  buy(a: Actor, item: BuyItem): boolean {
    if (!this.canBuy() || !a.alive) return false;
    // Selling back something bought this phase.
    const prevIdx = a.purchases.findIndex((p) => p.item === item);
    if (prevIdx >= 0) return this.sell(a, item);
    if (item === 'light' || item === 'heavy') {
      const def = SHIELDS[item];
      if (a.shield >= def.amount) return false;
      const lightIdx = a.purchases.findIndex((p) => p.item === 'light');
      const refund = item === 'heavy' && lightIdx >= 0 ? a.purchases[lightIdx].cost : 0;
      if (this.economy.get(a.id) + refund < def.cost) return false;
      if (refund) {
        this.economy.refund(a.id, refund);
        a.purchases.splice(lightIdx, 1);
      }
      this.economy.spend(a.id, def.cost);
      a.purchases.push({ item, cost: def.cost, prevShield: a.shield } as PurchaseRecord);
      a.shield = def.amount;
      this.emit({ type: 'buy', actor: a.id, item, sold: false });
      return true;
    }
    const def = WEAPONS[item];
    if (def.slot === 'melee' || def.slot === 'charge') return false;
    const slot = def.slot;
    const current = a.weapons[slot];
    if (current && current.def.id === item) return false;
    // Selling back a weapon bought this phase in the same slot frees its credits.
    const sameSlotIdx = a.purchases.findIndex((p) => p.item !== 'light' && p.item !== 'heavy' && WEAPONS[p.item as WeaponId].slot === slot);
    const refund = sameSlotIdx >= 0 ? a.purchases[sameSlotIdx].cost : 0;
    if (this.economy.get(a.id) + refund < def.cost) return false;
    let replaced: WeaponInstance | null = current;
    if (sameSlotIdx >= 0) {
      const rec = a.purchases[sameSlotIdx] as PurchaseRecord;
      replaced = rec.replaced ?? null;
      this.economy.refund(a.id, refund);
      a.purchases.splice(sameSlotIdx, 1);
    }
    this.economy.spend(a.id, def.cost);
    a.purchases.push({ item, cost: def.cost, replaced } as PurchaseRecord);
    a.weapons[slot] = makeWeapon(item);
    a.spentThisRound += def.cost;
    a.slot = slot;
    a.resetWeaponState();
    this.emit({ type: 'buy', actor: a.id, item, sold: false });
    return true;
  }

  sell(a: Actor, item: BuyItem): boolean {
    if (!this.canBuy()) return false;
    const idx = a.purchases.findIndex((p) => p.item === item);
    if (idx < 0) return false;
    const rec = a.purchases[idx] as PurchaseRecord;
    a.purchases.splice(idx, 1);
    this.economy.refund(a.id, rec.cost);
    if (item === 'light' || item === 'heavy') a.shield = rec.prevShield ?? 0;
    else {
      const slot = WEAPONS[item].slot as 'primary' | 'secondary';
      a.weapons[slot] = rec.replaced ?? (slot === 'secondary' ? makeWeapon('pike') : null);
      a.slot = a.bestSlot();
      a.resetWeaponState();
    }
    this.emit({ type: 'buy', actor: a.id, item, sold: true });
    return true;
  }

  // ---------------------------------------------------------------- combat

  private readonly weaponEvents: WeaponEvents = {
    onEquip: (a, def) => this.emit({ type: 'equip', actor: a.id, weapon: def.id }),
    onReload: (a, def, empty) => this.emit({ type: 'reload', actor: a.id, weapon: def.id, empty }),
    onDryFire: (a) => this.emit({ type: 'dryfire', actor: a.id }),
    onZoom: (a, level) => this.emit({ type: 'zoom', actor: a.id, level }),
  };

  private readonly moveEvents: MoveEvents = {
    onJump: (a) => this.emit({ type: 'jump', actor: a.id }),
    onLand: (a, impact) => this.emit({ type: 'land', actor: a.id, impact }),
    onFootstep: (a) => {
      const b = a.body;
      const surface = b.y > 2 ? 'metal' : 'concrete';
      this.emit({ type: 'footstep', actor: a.id, x: b.x, y: b.y, z: b.z, surface });
      this.noise(a, MOVE.footstepRange);
    },
  };

  noise(a: Actor, radius: number): void {
    this.noises.push({ x: a.body.x, y: a.body.y, z: a.body.z, t: this.time, team: a.team, actor: a.id, radius });
    if (this.noises.length > 64) this.noises.shift();
  }

  private fire(a: Actor, req: FireRequest): void {
    const ox = a.body.x;
    const oy = a.eyeY;
    const oz = a.body.z;
    const def = req.def;
    if (def.fireMode === 'melee') {
      dirFromAngles(req.yaw, req.pitch, dirTmp);
      traceShot(this.map.world, this.actors, a, ox, oy, oz, dirTmp.x, dirTmp.y, dirTmp.z, def.range, 0, trace);
      const hit = trace.hit;
      this.emit({ type: 'melee', actor: a.id, heavy: req.heavy, hit: !!hit });
      if (hit) this.applyHit(a, hit.actor, hit.zone, req.heavy ? MELEE_HEAVY_DAMAGE : def.damage[0].body, def.id, false, hit.x, hit.y, hit.z);
      else if (trace.impacts.length) {
        const im = trace.impacts[0];
        this.emit({ type: 'impact', x: im.x, y: im.y, z: im.z, nx: im.nx, ny: im.ny, nz: im.nz, mat: im.mat });
      }
      this.noise(a, 8);
      return;
    }
    dirFromAngles(req.yaw, req.pitch, dirTmp);
    for (let p = 0; p < def.pellets; p++) {
      applySpread(dirTmp, req.spread, this.rng, spreadTmp);
      traceShot(this.map.world, this.actors, a, ox, oy, oz, spreadTmp.x, spreadTmp.y, spreadTmp.z, def.range, def.penetration, trace);
      const tracer = def.pellets === 1 || p % 4 === 0;
      if (tracer) this.emit({ type: 'shot', actor: a.id, weapon: def.id, ox, oy, oz, ex: trace.endX, ey: trace.endY, ez: trace.endZ, tracer: p === 0 || def.pellets > 1 });
      for (const im of trace.impacts) this.emit({ type: 'impact', x: im.x, y: im.y, z: im.z, nx: im.nx, ny: im.ny, nz: im.nz, mat: im.mat });
      if (trace.hit) {
        const h = trace.hit;
        const dmg = damageFor(def, h.zone, h.t) * trace.mult;
        this.applyHit(a, h.actor, h.zone, dmg, def.id, trace.wallbang, h.x, h.y, h.z);
      }
    }
    this.noise(a, def.suppressed ? 14 : 45);
  }

  applyHit(attacker: Actor, victim: Actor, zone: HitZone, amount: number, weapon: WeaponId, wallbang: boolean, x: number, y: number, z: number): void {
    if (!victim.alive) return;
    const r = applyDamage(victim, amount);
    attacker.record(attacker.dealt, victim.id, zone, r.dealt);
    victim.record(victim.taken, attacker.id, zone, r.dealt);
    attacker.stats.damage += r.dealt;
    victim.lastDamageFrom = attacker.id;
    victim.lastDamageTime = this.time;
    applyTag(victim);
    this.emit({ type: 'hit', attacker: attacker.id, victim: victim.id, zone, damage: r.dealt, killed: r.killed, x, y, z, wallbang });
    this.ai.onDamaged(victim, attacker);
    if (r.killed) this.kill(victim, attacker, weapon, zone === 'head', wallbang);
  }

  kill(victim: Actor, killer: Actor | null, weapon: WeaponId | 'detonation', headshot: boolean, wallbang: boolean): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.health = 0;
    victim.deathTime = this.time;
    victim.stats.deaths += 1;
    victim.killedBy = killer?.id ?? -1;
    victim.body.vx = victim.body.vz = 0;
    if (victim.hasCharge) {
      victim.hasCharge = false;
      this.charge.carrier = -1;
      this.charge.dropped = v3(victim.body.x, victim.body.y, victim.body.z);
      this.emit({ type: 'chargeDropped', x: victim.body.x, y: victim.body.y, z: victim.body.z });
    }
    if (this.charge.defuser === victim.id) this.charge.defuser = -1;
    if (this.charge.planting === victim.id) this.charge.planting = -1;
    if (killer && killer.team !== victim.team) {
      killer.stats.kills += 1;
      killer.roundKills += 1;
      killer.stats.score += 150 + (headshot ? 30 : 0) + (this.firstBlood ? 0 : 50);
      if (headshot) killer.stats.headshots += 1;
      this.economy.onKill(killer.id);
      this.firstBlood = true;
    }
    for (const a of this.actors) {
      if (a === killer || a.team === victim.team) continue;
      const t = a.dealt.get(victim.id);
      if (t && t.damage > 0) {
        a.stats.assists += 1;
        a.stats.score += 25;
      }
    }
    this.emit({ type: 'kill', killer: killer?.id ?? -1, victim: victim.id, weapon, headshot, wallbang, killerRoundKills: killer?.roundKills ?? 0 });
    this.ai.onKill(victim, killer);
    // Clutch tracking
    for (const team of [0, 1] as TeamId[]) {
      const mine = this.aliveCount(team);
      const theirs = this.aliveCount(team === 0 ? 1 : 0);
      if (mine === 1 && theirs >= 2 && !this.clutch) {
        const last = this.actors.find((a) => a.team === team && a.alive);
        if (last) this.clutch = { actor: last.id, team };
      }
    }
    if (this.aliveCount(victim.team) === 0) this.handleRoundEvents(this.rsm.teamEliminated(victim.team));
  }

  // ---------------------------------------------------------------- tick

  step(dt: number): void {
    if (this.frozen) {
      this.handleRoundEvents(this.rsm.update(dt));
      return;
    }
    this.time += dt;
    const phase = this.rsm.phase;
    for (const a of this.actors) a.savePrev();
    this.ai.update(dt);

    // Plant / defuse intentions lock movement and firing.
    const planter = this.charge.carrier >= 0 ? this.actors[this.charge.carrier] : null;
    const planting = planter && planter.input.use && this.canPlant(planter) ? planter : null;
    let defuser: Actor | null = null;
    if (phase === 'PLANTED') {
      const cur = this.charge.defuser >= 0 ? this.actors[this.charge.defuser] : null;
      if (cur && cur.input.use && this.canDefuse(cur)) defuser = cur;
      else for (const a of this.actors) if (a.input.use && this.canDefuse(a)) {
        defuser = a;
        break;
      }
    }

    for (const a of this.actors) {
      if (!a.alive) continue;
      a.yaw = a.input.yaw;
      a.pitch = Math.max(-1.45, Math.min(1.45, a.input.pitch));
      const locked = a === planting || a === defuser;
      if (locked) {
        a.input.moveF = 0;
        a.input.moveR = 0;
        a.input.jump = false;
        a.input.fire = false;
      }
      stepMovement(a, this.map.world, dt, this.moveEvents, false);
      // Fell out of the world (should not happen): put back at spawn.
      if (a.body.y < -20) this.spawnActor(a, a.id % 5);
      if (phase === 'END' && a.isBot) a.input.fire = false;
      const req = updateWeapon(a, dt, this.time, this.opts.infiniteAmmo, this.weaponEvents);
      if (req && !locked) this.fire(a, req);
      if (a.input.interact) {
        a.input.interact = false;
        const d = this.doors.switchNear(a.body.x, a.eyeY - 0.3, a.body.z);
        if (d) this.doors.activate(d, this.doorEv);
      }
    }

    // Charge pickup
    if (this.charge.dropped && (phase === 'LIVE' || phase === 'BUY')) {
      const p = this.charge.dropped;
      for (const a of this.actors) {
        if (!a.alive || a.team !== this.rsm.attackers) continue;
        if (Math.hypot(a.body.x - p.x, a.body.z - p.z) < 1.3 && Math.abs(a.body.y - p.y) < 1.5) {
          a.hasCharge = true;
          this.charge.carrier = a.id;
          this.charge.dropped = null;
          this.emit({ type: 'chargePickup', actor: a.id });
          break;
        }
      }
    }

    // Planting
    const ce = this.chargeEv;
    ce.length = 0;
    if (phase === 'LIVE') {
      if (planting) {
        if (this.charge.planting !== planting.id) this.emit({ type: 'plantStart', actor: planting.id });
        this.charge.planting = planting.id;
        this.chargeSim.tickPlant(true, dt, ce);
      } else if (this.charge.planting >= 0) {
        this.charge.planting = -1;
        this.chargeSim.tickPlant(false, dt, ce);
      }
    }
    if (phase === 'PLANTED') {
      if (defuser) {
        if (this.charge.defuser !== defuser.id) this.emit({ type: 'defuseStart', actor: defuser.id });
        this.charge.defuser = defuser.id;
        this.chargeSim.tickDefuse(true, dt, ce);
      } else {
        this.charge.defuser = -1;
        this.chargeSim.tickDefuse(false, dt, ce);
      }
      this.chargeSim.tickTimer(dt, ce);
    }
    for (const e of ce) this.onChargeEvent(e);

    this.doorEv.length = 0;
    this.doors.update(dt, this.doorEv);
    for (const e of this.doorEv) this.emit(e);
    this.doorEv.length = 0;

    this.visTimer -= dt;
    if (this.visTimer <= 0) {
      this.visTimer = 0.1;
      this.updateVisibility();
    }

    this.handleRoundEvents(this.rsm.update(dt));
  }

  private onChargeEvent(e: ChargeEvent): void {
    switch (e.type) {
      case 'plantStage':
        if (this.charge.planting >= 0) this.emit({ type: 'plantStage', actor: this.charge.planting, stage: e.stage });
        break;
      case 'planted': {
        const a = this.actors[this.charge.planting];
        const site = this.siteAt(a.body.x, a.body.y + 0.1, a.body.z);
        this.charge.planted = v3(a.body.x, a.body.y, a.body.z);
        this.charge.site = site?.id ?? 'A';
        this.charge.planter = a.id;
        this.charge.carrier = -1;
        this.charge.planting = -1;
        a.hasCharge = false;
        a.stats.plants += 1;
        a.stats.score += 50;
        this.handleRoundEvents(this.rsm.plant());
        this.economy.onPlant(this.actors.filter((x) => x.team === this.rsm.attackers).map((x) => x.id));
        this.emit({ type: 'planted', actor: a.id, site: this.charge.site, x: a.body.x, y: a.body.y, z: a.body.z });
        this.noise(a, 200);
        this.ai.onPlanted();
        break;
      }
      case 'defuseCheckpoint':
        this.emit({ type: 'defuseCheckpoint', actor: this.charge.defuser });
        break;
      case 'defused': {
        const a = this.actors[this.charge.defuser];
        a.stats.defuses += 1;
        a.stats.score += 50;
        this.emit({ type: 'defused', actor: a.id });
        this.handleRoundEvents(this.rsm.defused());
        break;
      }
      case 'beep':
        this.emit({ type: 'chargeBeep', remaining: e.remaining });
        break;
      case 'detonate':
        // Detonation is driven by the round state machine's timer (same duration).
        break;
    }
  }

  /** Who can see whom (view cone + line of sight). Used by bots and the minimap. */
  private updateVisibility(): void {
    this.visibleTo[0].clear();
    this.visibleTo[1].clear();
    for (const a of this.actors) {
      if (!a.alive) continue;
      for (const e of this.actors) {
        if (!e.alive || e.team === a.team || this.visibleTo[a.team].has(e.id)) continue;
        if (this.canSee(a, e, 1.9)) this.visibleTo[a.team].add(e.id);
      }
    }
  }

  /** View-cone + LOS test (half-angle in radians). */
  canSee(a: Actor, e: Actor, halfFov: number): boolean {
    const dx = e.body.x - a.body.x;
    const dz = e.body.z - a.body.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 90) return false;
    if (dist > 2.5) {
      const ang = Math.atan2(-dx, -dz);
      let d = ang - a.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) > halfFov) return false;
    }
    const ey = a.eyeY;
    const w = this.map.world;
    const top = e.body.y + e.height - 0.15;
    if (lineOfSight(w, a.body.x, ey, a.body.z, e.body.x, top, e.body.z)) return true;
    return lineOfSight(w, a.body.x, ey, a.body.z, e.body.x, e.body.y + e.height * 0.55, e.body.z);
  }

  /** Remaining time shown on the HUD. */
  get clock(): number {
    return Math.max(0, this.rsm.timer);
  }

  get startCredits(): number {
    return ECONOMY.start;
  }
}

interface PurchaseRecord {
  item: string;
  cost: number;
  replaced?: WeaponInstance | null;
  prevShield?: number;
}

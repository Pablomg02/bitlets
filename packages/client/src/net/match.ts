import {
  ATTACKS, MEGA, ARMOR_IDS, unpackArmor,
  ABILITY_IDS, AMMO_IDS, MUZZLE, BIT_RADIUS, BOXES, BUGS, BUG_FLAG, BUG_IDS, FLAG, FROST_SECONDS, METEOR_SECONDS, PATCHES, PATCH_IDS, PET_IDS, PRESS, TICK_RATE, SHOVE, TRAIT_IDS, VEHICLE_IDS, WARES, WEAPONS, WEAPON_IDS, angleTo, clamp, marksOn, getWorld, girthOf, gunStats, isAiming, loadedOf, shoots, unpackFinish,
  type BitInfo, type BitRow, type BugRow, type Drivable, type FriendRow, type FxEvent, type Ground, type Gun, type Held, type InputTick, type LootRow, type MarketRow, type MegaRow, type RoundRow, type Ware, type Self, type Snapshot, type VehicleRow, type Weapon, type WeaponId, type TraitId,
} from '@bitlets/shared';
import { FLASH, WIPE_SECONDS, emptyScene, type BitView, type BugView, type SceneState, type VehicleView } from '../render/scene.ts';
import { Prediction } from './prediction.ts';
import { Timeline } from './timeline.ts';

/** Tokens from which whoever has the most is in the lead. */
export const LEAD = 100;
export interface Controls { mx: number; my: number; a: number; fire: boolean; /** Abilities pressed since the last tick. */ press: number }
export interface FloatingNumber { x: number; y: number; n: number; kind: 'mine' | 'dealt' | 'armor'; age: number; dx: number; /** Who was hurt, and who did it: -1 for any bug. */ of: number; by: number }
interface Bullet { x: number; y: number; vx: number; vy: number; left: number; by: number; ours: boolean; cold: boolean }
interface Anim { phase: number; recoil: number; squash: number; flash: number; /** Seconds left of its ray, and how hot it is. */ burning: number; heat: number }

const DT = 1 / TICK_RATE;
/** Seconds by which the estimated clock can trail the latest sample, and how far behind it the picture can be. */
const CLOCK_RESET = 1, MAX_DELAY = 0.25;
/** Seconds that a ray stays in sight after each moment of it: a bit more than what the next one takes. */
const RAY = 0.16;
/** Seconds in which the pellets of one shot arrive, some on a snapshot and some on the next ones. Less than what any weapon that has them takes to shoot again. */
const ONE_SHOT = 0.14;
/** Where the numbers over somebody go, from the middle, and the seconds until one has gone up enough to leave its place. */
const PLACES = [0, 38, -38], ROOM = 0.22;
/** How close to us a line has to pass to be pointing at us. */
const CLOSE_CALL = 50;
/** Seconds that somebody who stops aiming at us stays in the picture. */
const CALM_DOWN = 0.8;
const LIFE: Record<FxEvent['k'], number> = { shot: 0, beam: 0.28, hook: 0.3, slash: 0.18, flash: 0.1, spark: 0.2, guard: 0.25, puff: 0.7, jar: 0.55, pry: 0.45, lid: 0.6, call: 0.9, boom: 0.6, ring: 0.5, warn: 0.9, ghost: 0.35, hurt: 0, reload: 0, ray: 0, freeze: 0.6, meteor: METEOR_SECONDS + 0.5, frost: FROST_SECONDS + 0.7, fall: MEGA.landing, lane: MEGA.lane.warning + 0.35 };
/** The same one has a time of its own when it comes from somebody else. */
const lifeOf = (e: FxEvent) => (e.k === 'warn' ? e.left : e.k === 'fall' && !e.r ? 1.3 : e.k === 'boom' && e.wipe ? WIPE_SECONDS : LIFE[e.k]);
const radiusOf = (b: BugView) => girthOf(b.type, b.hp) * (b.half ? BUGS.worm.splits : 1);
const newAnim = (): Anim => ({ phase: 0, recoil: 0, squash: 1, flash: -1, burning: 0, heat: 0 });
const mixAngle = (a: number, b: number, k: number) => a + angleTo(a, b) * k;

/** Usually things have the same place in two frames. Index the previous one only if the order changes. */
function previous<T extends { id: number }>(rows: T[]) {
  let index: Map<number, T> | undefined;
  return (id: number, i: number) => {
    if (rows[i]?.id === id) return rows[i];
    if (!index) {
      if (i >= rows.length) return undefined;
      index = new Map(); for (const row of rows) index.set(row.id, row);
    }
    return index.get(id);
  };
}

/** The match as this browser knows it: turns snapshots into a scene that moves at the screen's own pace. */
export class Match {
  readonly scene: SceneState;
  me: Self | null = null;
  /** The bit the camera follows. In the menu it is not ours to control. */
  id: number;
  top: [number, string, number, number, number][] = [];
  rank = 0;
  /** Where The Monolith is, or is going to be. */
  mega: MegaRow | null = null;
  /** Where the black market is or will be. */
  market: MarketRow | null = null;
  /** Where the strongest weapons are, as in the snapshots. */
  strong: [number, number, number][] = [];
  /** What an elimination says, and when it said it. */
  round: RoundRow | null = null; private roundAt = 0;
  /** We are the last one. */
  get won() { return !!this.round && this.round[13] === this.id; }
  /** It has ended, and who won it. */
  over = false; champion = '';
  /** Who the camera goes with: us or, once we are out of an elimination, somebody who is still in. */
  get followed() { return this.round && !this.me ? this.round[12] || this.id : this.id; }
  /** Where the edge is right now and the seconds until it moves or stops. Between two words of the server it goes on as it was going. */
  edgeAt(now: number) { const o = this.round; if (!o) return null; const said = o[6] / 10, left = Math.max(0, said - Math.min(2, now - this.roundAt)), k = o[7] && said > 0 ? 1 - left / said : 0, mix = (i: number) => o[i]! + (o[i + 3]! - o[i]!) * k; return { x: mix(0), y: mix(1), r: mix(2), left }; }
  /** Of the weapon that it sells. */
  get marketTrait(): TraitId | null { return TRAIT_IDS[(this.market?.[4] ?? 0) - 1] ?? null; }
  /** What is left to buy there. */
  get wares(): Ware[] { const m = this.market; return m && m[1] ? WARES.filter((_, i) => m[3] & (1 << i)) : []; }
  /** The friends it plays with, wherever they are. */
  friends: FriendRow[] = [];
  day = 0.05;
  numbers: FloatingNumber[] = [];
  shake = 0;
  /** Whoever is aiming at us with a weapon that shows a line. */
  threat: BitView | BugView | null = null;
  /** Seconds since its line pointed at us. */
  private threatAge = 0;
  /** Whom our own ray is on, and how hot it is. */
  private burnt: number | null = null; private heat = 0; private sinceBurnt = 9;
  prediction: Prediction | null = null;
  /** Heard for every effect as it is shown. */
  onFx: (e: FxEvent) => void = () => {};
  readonly people = new Map<number, BitInfo>();

  private controlled: boolean; private mates = new Set<number>();
  private bits = new Timeline<BitRow>(1, 2); private bugs = new Timeline<BugRow>(2, 3); private vehicles = new Timeline<VehicleRow>(1, 2); private loot = new Timeline<LootRow>(2, 3);
  private anims = new Map<number, { id: number; visible: boolean; state: Anim }>();
  /** How far it is with the box that it is opening, from 0 to 1. The server only says which one: the seconds are counted here. */
  opening = 0;
  private boxes: Snapshot['boxes'] = [];
  private smokes: { id: number; x: number; y: number; born: number; until: number }[] = [];
  private flying: Bullet[] = [];
  private radii: number[] = [];
  /** Effects held until the picture catches up. Keep their times beside them, without wrapping every event. */
  private waiting: FxEvent[] = []; private due: number[] = [];
  private seq = 0; private batch: InputTick[] = []; private sinceShot = 9; private lastShot = ''; private lastLoaded = 0; private sinceReload = 9; private aim = 0; private firing = false;
  private clock: number | null = null; private jitter = 0; private delay = 0.1; private behind = 0;

  /** Where it happens. */
  readonly world: Ground;
  constructor(id: number, controlled: boolean, world: Ground = getWorld()) { this.id = id; this.controlled = controlled; this.world = world; this.scene = { ...emptyScene(), machines: world.machines }; }

  /* ---------- From the server ---------- */
  receive(m: Snapshot, now: number) {
    const t = m.n / TICK_RATE, sample = t - now;
    // The fastest message ever seen tells the real difference between both clocks; the rest are late by some amount.
    if (this.clock === null || Math.abs(sample - this.clock) > CLOCK_RESET) { this.clock = sample; this.jitter = 0; } else this.clock += (sample - this.clock) * (sample > this.clock ? 0.2 : 0.002);
    this.jitter = Math.max(this.jitter * 0.985, this.clock - sample);
    for (const i of m.info ?? []) this.people.set(i.id, i);
    // Frames never run backwards. Even with no frames for a while, the next one cannot predate both clock limits.
    const before = Math.max(this.behind, t - CLOCK_RESET - MAX_DELAY);
    this.bits.push(t, m.bits, before); this.bugs.push(t, m.bugs, before); this.vehicles.push(t, m.vehicles, before); this.loot.push(t, m.loot, before);
    // One that was already there does not grow again in front of us.
    if (m.smokes.length) {
      const prior = previous(this.smokes);
      this.smokes = m.smokes.map(([id, x, y, left], i) => ({ id, x, y, born: prior(id, i)?.born ?? (left / 10 > PATCHES.smoke.seconds - 0.5 ? now : -Infinity), until: now + left / 10 }));
    } else this.smokes.length = 0;
    this.boxes = m.boxes; if (!m.me?.opening) this.opening = 0;
    if (m.top) { this.top = m.top; this.rank = m.rank ?? 0; this.mega = m.mega ?? null; this.market = m.market ?? null; this.strong = m.strong ?? []; this.round = m.round ?? null; this.roundAt = now; this.scene.market = this.market?.[1] ? this.market[0] : null; }
    this.day = m.day; this.friends = m.friends ?? []; this.mates.clear(); for (const f of this.friends) this.mates.add(f[0]);
    this.me = m.me;
    if (!m.me) this.prediction = null;
    else if (this.controlled) {
      const v = this.drivable(m.me), passenger = m.me.vehicle >= 0 && !v;
      if (this.prediction) this.prediction.correct(m.me, m.ack, v, passenger); else this.prediction = new Prediction(m.me, v, passenger, this.world);
    }
    // What involves us is shown right away; the rest waits until its moment is drawn. A warning cannot wait: it is there to give time.
    for (const e of m.fx) {
      const own = 'o' in e && e.o === this.id, onMe = e.k === 'hurt' && e.v === this.id;
      if (this.controlled && own && (e.k === 'shot' || e.k === 'beam' || e.k === 'ray' || e.k === 'slash' || (e.k === 'reload' && this.sinceReload < 0.9))) continue;
      // It started for something that only the server knew, such as an upload that has just been cancelled.
      if (own && e.k === 'reload') this.sinceReload = 0;
      if (this.controlled && (own || onMe || e.k === 'meteor' || e.k === 'warn' || e.k === 'frost' || e.k === 'fall' || e.k === 'lane')) this.show(e); else { this.waiting.push(e); this.due.push(t); }
    }
  }
  private drivable(me: Self): Drivable | null {
    const row = me.vehicle >= 0 ? this.vehicles.latest(me.vehicle) : undefined; if (!row || row[5] !== this.id) return null;
    const old = this.prediction?.vehicleAngle;
    // The row is rounded: keep our own angle while it says the same.
    const a = row[3] / 100, exact = old !== null && old !== undefined && Math.abs(angleTo(old, a)) < 0.006 ? old : a;
    return { kind: VEHICLE_IDS[row[7]]!, x: me.x, y: me.y, a: exact, battery: row[4] / 100, speed: Math.hypot(me.vx, me.vy) };
  }

  /* ---------- Our own bit ---------- */
  /** Advances one tick of 1/60 s. Returns the message to send, every other tick. */
  tick(c: Controls): { t: 'in'; s: number; q: InputTick[] } | null {
    if (!this.me || !this.prediction) { this.batch = []; return null; }
    const press = (c.fire ? PRESS.fire : 0) | c.press, q: InputTick = [Math.round(c.mx * 100), Math.round(c.my * 100), Math.round(c.a * 100), press];
    this.aim = q[2] / 100; this.seq++;
    const { gun } = this.prediction, reloading = gun.reload > 0, done = this.prediction.press(this.seq, q); this.batch.push(q);
    this.sinceShot += DT; this.sinceReload += DT; this.sinceBurnt += DT; this.firing = shoots(this.prediction.gun, c.fire) && !this.prediction.gun.reload;
    if (done === 'shot' || done === 'shove') this.fire(gun.weapon, done === 'shove', loadedOf(this.prediction.gun.weapon));
    if (!reloading && gun.reload > 0) { this.sinceReload = 0; this.show({ k: 'reload', x: this.me.x, y: this.me.y, o: this.id }); }
    if (this.batch.length < 2) return null;
    const m = { t: 'in' as const, s: this.seq, q: this.batch }; this.batch = [];
    return m;
  }
  private fire(held: Held, empty: boolean, loaded: number) {
    const { id } = held, w = gunStats(held), at = this.scene.bits.find((b) => b.id === this.id); if (!at) return;
    const a = this.aim, x = at.x + Math.cos(a) * 34, y = at.y + Math.sin(a) * 34;
    // A correction from the server may make it look as if the same shot happened twice. With another weapon, or with no bullets left, it is never the same one.
    // The bullets of a burst come so close together that time cannot tell them apart: the ones left in the magazine do.
    const kind = empty ? 'shove' : id; if (kind === this.lastShot && this.sinceShot < (empty ? SHOVE.cooldown : w.cooldown) - DT * 3 && !(w.burst && loaded < this.lastLoaded)) return;
    this.sinceShot = 0; this.lastShot = kind; this.lastLoaded = loaded;
    if (w.kind === 'melee' || empty) this.show({ k: 'slash', x: at.x, y: at.y, a, o: this.id });
    else if (w.kind === 'beam') { const len = this.world.cast(at.x, at.y, a, w.range); this.show({ k: 'beam', x, y, x2: at.x + Math.cos(a) * len, y2: at.y + Math.sin(a) * len, o: this.id }); this.shake = Math.max(this.shake, 5); }
    else if (w.kind === 'ray') {
      const { length, on } = this.reach(at, w.range), same = on !== null && on === this.burnt && this.sinceBurnt < w.heat!.grace, heat = same ? Math.min(1, this.heat + w.cooldown / w.heat!.seconds) : 0;
      // A shield cools it down. While it is on nobody it keeps what it had, for a moment.
      if (on !== null) { this.burnt = this.scene.bits.find((o) => o.id === on)?.shield ? null : on; this.heat = heat; this.sinceBurnt = 0; }
      this.show({ k: 'ray', x, y, x2: at.x + Math.cos(a) * length, y2: at.y + Math.sin(a) * length, r: Math.round(heat * 10), o: this.id }); this.shake = Math.max(this.shake, 0.6 + heat);
    }
    else { for (let i = 0; i < (w.pellets ?? 1); i++) this.show({ k: 'shot', x, y, a: a + (Math.random() * 2 - 1) * w.spread!, w: id, o: this.id }); this.shake = Math.max(this.shake, 1 + Math.min(5, w.damage * (w.pellets ?? 1) * 0.07)); }
  }

  private sameTeam(a: number, b: number) {
    const p = this.bits.latest(a), q = this.bits.latest(b); if (a === b) return true; if (!p || !q || (p[7] | q[7]) & FLAG.traitor) return false;
    return this.side(p) === this.side(q);
  }
  /** Whose team it is in: that of its boss, or its own. Our friends are in ours, and so are their allies. Nobody says who the friends of others are. */
  private side(row: BitRow): number { const boss = row[10] >= 0 ? row[10] : row[0]; return this.mates.has(boss) ? this.id : boss; }
  /** Whether somebody could still join a team: neither an ally nor the boss of anybody in sight. */
  isFree(id: number): boolean { const row = this.bits.latest(id); return !!row && id !== this.id && row[10] < 0 && !this.mates.has(id) && !this.scene.bits.some((b) => this.bits.latest(b.id)?.[10] === id); }
  /** Where a ray ends, and who it is on. */
  private reach(b: { id: number; x: number; y: number; a: number }, range: number, bug = false): { length: number; on: number | null } {
    let length = this.world.cast(b.x, b.y, b.a, range + MUZZLE), on: number | null = null; const ca = Math.cos(b.a), sa = Math.sin(b.a), ours = this.sameTeam(b.id, this.id), rider = this.scene.bits.find((o) => o.id === b.id);
    // It goes through the team of whoever shoots, except a person who aims at their own boss.
    const turnsOn = (o: BitView) => this.bits.latest(b.id)?.[10] === o.id && !rider?.bot && !(rider?.ride && rider.ride === o.ride);
    const look = (o: { id: number; x: number; y: number }, r: number) => { const dx = o.x - b.x, dy = o.y - b.y, along = dx * ca + dy * sa; if (along > 0 && along - r * 0.5 < length && Math.abs(dy * ca - dx * sa) < r + 4) { length = Math.max(MUZZLE, along - r * 0.5); on = o.id; } };
    for (const o of this.scene.bits) if (o.id !== b.id && (!this.sameTeam(b.id, o.id) || turnsOn(o))) look(o, BIT_RADIUS);
    // Whose helper it is, is only known when it is ours.
    // Bugs do not hurt each other.
    for (const o of this.scene.bugs) if (bug ? o.helper : !o.helper || ours !== (o.helper === 'ours')) look(o, radiusOf(o));
    return { length, on };
  }

  /** What somebody has in the hands, to know how far it reaches. A shot only says the kind: by now they may hold another. */
  private gunOf(id: number, w: WeaponId): Gun { const b = this.scene.bits.find((o) => o.id === id), held = b ? { id: b.weapon, trait: b.trait, mk: b.mk } : this.scene.bugs.find((o) => o.id === id)?.gun; return held?.id === w ? { id: w, ...(held.trait ? { trait: held.trait } : {}), ...(held.mk ? { mk: held.mk } : {}) } : w; }

  /* ---------- Effects ---------- */
  private anim(id: number, visible = false) {
    let a = this.anims.get(id);
    if (!a) this.anims.set(id, (a = { id, visible, state: newAnim() })); else if (visible) a.visible = true;
    return a.state;
  }
  private show(e: FxEvent) {
    this.onFx(e); if (e.k === 'reload') return;
    const { fx, debris } = this.scene;
    switch (e.k) {
      case 'shot': { const w = gunStats(this.gunOf(e.o, e.w)); this.flying.push({ x: e.x, y: e.y, vx: Math.cos(e.a) * w.speed!, vy: Math.sin(e.a) * w.speed!, left: w.range / w.speed!, by: e.o, ours: this.sameTeam(e.o, this.id), cold: !!w.chill }); this.anim(e.o).recoil = 1;
        // All its pellets come out of one flash.
        const last = fx.at(-1); if (!(last?.e.k === 'flash' && last.e.o === e.o && !last.age)) fx.push({ e: { k: 'flash', x: e.x, y: e.y, a: e.a, o: e.o }, age: 0, life: LIFE.flash, seed: Math.random() * 6 }); return; }
      case 'hurt': {
        // A ray hurts ten times a second, and so do the fast weapons: between two hits it always looks like itself for a moment.
        const a = this.anim(e.v), ray = e.o < 0 ? this.scene.bugs.some((b) => b.ray) : this.anim(e.o).burning > 0; if (a.flash < (ray ? -0.12 : -0.015)) a.flash = FLASH; if (!ray || a.flash === FLASH) a.squash = 0.8;
        if (e.v === this.id) this.shake = Math.min(10, this.shake + e.n * 0.15);
        if (e.v === this.id || e.o === this.id) this.count(e, ray);
        return;
      }
      case 'boom':
        // Whoever has another way of deleting leaves no pieces of this one.
        for (let i = 0; i < (e.wipe ? 0 : 12); i++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 190; debris.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.4 + Math.random() * 0.5, size: 5 + Math.random() * 6, color: i % 3 ? e.c ?? '#c9c4ea' : '#ffffff' }); }
        break;
      case 'ray': { const a = this.anim(e.o); a.burning = RAY; a.heat = e.r / 10; a.recoil = 0.25; if (Math.random() < 0.6) debris.push({ x: e.x2, y: e.y2, vx: Math.random() * 160 - 80, vy: Math.random() * 160 - 80, age: 0, life: 0.3, size: 2 + a.heat * 3, color: '#ff9ad8' }); return; }
      case 'freeze': for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; debris.push({ x: e.x, y: e.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, age: 0, life: 0.5, size: 5, color: '#dff6ff' }); } break;
      case 'beam': case 'slash': this.anim(e.o).recoil = 1; break;
      case 'ring': if (e.wide && e.r > 140 && this.distance(e.x, e.y) < 900) this.shake = Math.max(this.shake, 6); break;
      default: break;
    }
    if (fx.length < 260) fx.push({ e, age: 0, life: lifeOf(e), seed: Math.random() * 6 });
  }
  /** Shows damage that involves us. A shot is one number whatever it is made of, and so is a ray while it burns: only what armour takes goes apart. */
  private count(e: Extract<FxEvent, { k: 'hurt' }>, ray: boolean) {
    const kind = e.armor ? 'armor' as const : e.v === this.id ? 'mine' as const : 'dealt' as const, together = ray ? 0.3 : this.hasPellets(e.o) ? ONE_SHOT : 0, taken = new Set<number>();
    for (const q of this.numbers) {
      if (q.of !== e.v) continue;
      if (q.by === e.o && q.kind === kind && q.age < together) { q.n += e.n; if (ray) { q.age = 0.05; q.x = e.x; q.y = e.y; } return; }
      if (q.age < ROOM) taken.add(q.dx);
    }
    this.numbers.push({ x: e.x, y: e.y, n: e.n, kind, of: e.v, by: e.o, age: 0, dx: PLACES.find((d) => !taken.has(d)) ?? Math.random() * 24 - 12 });
  }
  /** Whether what somebody shoots comes out in pellets. Damage does not say which bug it comes from. */
  private hasPellets(id: number) {
    const has = (w?: string) => !!(WEAPONS as Record<string, Weapon>)[w ?? '']?.pellets;
    return id < 0 ? this.scene.bugs.some((b) => b.gun?.drawn && has(b.gun.id)) : (id === this.id && has(this.lastShot)) || has(this.scene.bits.find((b) => b.id === id)?.weapon);
  }
  /** Close enough to The Monolith, or to where it is about to fall, to need to see further. */
  get nearMega(): { x: number; y: number } | null { const m = this.mega; return m && (m[0] === 2 || (m[0] === 1 && m[3] <= MEGA.landing + 1)) && this.distance(m[1], m[2]) < MEGA.reach * 0.9 ? { x: m[1], y: m[2] } : null; }
  private distance(x: number, y: number) { const b = this.scene.bits.find((q) => q.id === this.id); return b ? Math.hypot(b.x - x, b.y - y) : Infinity; }

  /* ---------- Every frame ---------- */
  /** `k` is how far the frame falls between two ticks. */
  update(now: number, dt: number, k: number) {
    if (this.clock === null) return;
    this.delay += (clamp(0.06 + this.jitter, 0.07, MAX_DELAY) - this.delay) * Math.min(1, dt * 2);
    const t = Math.max(this.behind, now + this.clock - this.delay); this.behind = t;
    let kept = 0;
    for (let i = 0; i < this.waiting.length; i++) {
      if (this.due[i]! > t) { this.due[kept] = this.due[i]!; this.waiting[kept++] = this.waiting[i]!; }
      else this.show(this.waiting[i]!);
    }
    this.waiting.length = this.due.length = kept;

    const s = this.scene; s.vehicles = [];
    this.vehicles.visit(t, (id, a, b, q) => {
      const v: VehicleView = { id, kind: VEHICLE_IDS[b[7]]!, x: a[1] + (b[1] - a[1]) * q, y: a[2] + (b[2] - a[2]) * q, a: mixAngle(a[3] / 100, b[3] / 100, q), battery: b[4] / 100, driver: b[5], passenger: b[6] };
      s.vehicles.push(v);
    });
    this.addBits(t, dt, k); this.addBugs(t, dt); this.addLines(dt); this.addLoot(t, dt);
    // Whoever is hidden is not sent: if there is a bit in it, it is us, an ally or somebody who has given themselves away, and has to be seen.
    s.smokes = this.smokes.map(({ id, x, y, born, until }) => ({ id, x, y, k: clamp(Math.min((now - born) / 0.35, (until - now) / 0.5), 0, 1), thin: s.bits.some((b) => Math.hypot(b.x - x, b.y - y) < PATCHES.smoke.radius) }));
    const edge = this.edgeAt(now), o = this.round; s.edge = edge && o ? { x: edge.x, y: edge.y, r: edge.r, to: { x: o[3], y: o[4], r: o[5] } } : null;
    this.addBoxes(dt); this.fly(dt);
    for (const f of s.fx) f.age += dt; s.fx = s.fx.filter((f) => f.age < f.life);
    const drag = s.debris.length ? Math.exp(-dt * 3) : 1;
    for (const d of s.debris) { d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= drag; d.vy *= drag; } s.debris = s.debris.filter((d) => d.age < d.life);
    for (const n of this.numbers) n.age += dt; this.numbers = this.numbers.filter((n) => n.age < 0.7);
    this.shake *= Math.exp(-dt * 9);
  }

  private settle(id: number, speed: number, dt: number): Anim { const a = this.anim(id, true); a.phase += speed * dt * 0.06; a.recoil *= Math.exp(-dt * 14); a.flash -= dt; a.burning -= dt; a.squash += (1 - a.squash) * Math.min(1, dt * 12); return a; }

  private ride(id: number) { if (id >= 0) for (const v of this.scene.vehicles) if (v.id === id) return v; return null; }

  private addBits(t: number, dt: number, k: number) {
    const s = this.scene; s.bits = []; const best = this.top[0];
    this.bits.visit(t, (id, from, b, mix, vx, vy) => {
      const who = this.people.get(id); if (!who) return;
      const mine = id === this.id && this.controlled; if (mine && !this.prediction) return;
      const flags = b[7], allied = id !== this.id && this.sameTeam(id, this.id);
      let x = b[1], y = b[2], a = b[3] / 100, ride = this.ride(b[9]);
      if (mine) {
        const p = this.prediction!, at = p.position(k, dt), angle = p.vehicleAngle; [vx, vy] = p.velocity; ({ x, y } = at); a = angle ?? this.aim;
        ride = this.ride(this.me!.vehicle);
        if (ride && angle !== null) { ride.x = x; ride.y = y; ride.a = angle; } else if (ride) { x = ride.x - Math.cos(ride.a) * 20; y = ride.y - Math.sin(ride.a) * 20; }
      } else { x = from[1] + (b[1] - from[1]) * mix; y = from[2] + (b[2] - from[2]) * mix; a = mixAngle(from[3] / 100, a, mix); }
      const n = this.settle(id, ride ? 0 : Math.hypot(vx, vy), dt), me = mine ? this.me! : null, held = mine ? this.prediction!.gun.weapon : null;
      s.bits.push({
        id, name: who.name, bot: who.bot, level: who.level, look: who.look, league: who.league, lv: who.lv, marks: marksOn(held?.id ?? WEAPON_IDS[b[5]]!, who.marks), x, y, a, vx, vy, hp: me?.hp ?? b[4], tokens: b[8], weapon: held?.id ?? WEAPON_IDS[b[5]]!, ...(held ? { skin: held.skin, ...(held.trait ? { trait: held.trait } : {}), ...(held.mk ? { mk: held.mk } : {}) } : unpackFinish(b[6])), ...n,
        shield: !!(flags & FLAG.shield), cloak: !!(flags & FLAG.cloak), vest: !!(flags & FLAG.vest), armor: me ? me.armor : unpackArmor(b[12]), overclock: !!(flags & FLAG.overclock), encrypt: !!(flags & FLAG.encrypt), repair: !!(flags & FLAG.repair), blades: !!(flags & FLAG.blades), frost: !!(flags & FLAG.frost), frozen: !!(flags & FLAG.frozen), peace: !!(flags & FLAG.peace), ray: n.burning > 0 ? { length: 0, heat: n.heat } : null,
        firing: mine ? this.firing : !!(flags & FLAG.firing), traitor: !!(flags & FLAG.traitor), ride, upload: me?.upload ? clamp(me.upload[0] / me.upload[1], 0.001, 1) : b[11] ? clamp(1 - b[11] / 12, 0.05, 1) : 0,
        me: id === this.id && this.controlled, ally: allied, crown: !!best && best[0] === id && best[2] >= LEAD,
        line: (mine ? isAiming(this.prediction!.gun) && this.prediction!.vehicleAngle === null : flags & FLAG.aiming) ? { length: 0, hot: false } : null,
      } satisfies BitView);
    });
  }
  private addLines(dt: number) {
    const me = this.scene.bits.find((b) => b.id === this.id), { world } = this;
    let near = Infinity, threat: BitView | BugView | null = null, same: BitView | BugView | null = null;
    // Whoever goes out of sight does not come back with the ray that they had.
    const crowded = this.anims.size > 400;
    for (const a of this.anims.values()) {
      if (a.visible) a.visible = false;
      else if (crowded) this.anims.delete(a.id);
      else a.state.burning = 0;
    }
    for (const b of this.scene.bits) if (b.ray) b.ray.length = this.reach(b, gunStats(this.gunOf(b.id, b.weapon)).range).length;
    for (const b of this.scene.bugs) if (b.ray) b.ray.length = this.reach(b, gunStats(b.gun!).range, true).length;
    for (const group of [this.scene.bits, this.scene.bugs]) for (const b of group) {
      if (b.id === this.threat?.id) same = b;
      if (!b.line) continue;
      const { range } = gunStats('gun' in b ? b.gun! : this.gunOf(b.id, (b as BitView).weapon)); b.line.length = world.cast(b.x, b.y, b.a, range + MUZZLE); if (!me || b === me || ('ally' in b && b.ally)) continue;
      const dx = me.x - b.x, dy = me.y - b.y, along = dx * Math.cos(b.a) + dy * Math.sin(b.a), off = Math.abs(dy * Math.cos(b.a) - dx * Math.sin(b.a));
      b.line.hot = along > 0 && along < b.line.length + BIT_RADIUS && off < CLOSE_CALL;
      if (b.line.hot && along < near) { near = along; threat = b; }
    }
    // Between two, the picture stays with the one it already shows.
    if (same?.line?.hot) threat = same;
    // A hand that shakes must not make the picture shake too.
    if (threat) this.threatAge = 0; else if ((this.threatAge += dt) < CALM_DOWN) threat = same;
    this.threat = threat;
  }
  private addBugs(t: number, dt: number) {
    this.scene.bugs = [];
    this.bugs.visit(t, (id, a, b, k, vx, vy) => {
      const type = BUG_IDS[b[1]]!, speed = Math.hypot(vx, vy), n = this.settle(id, speed, dt);
      const bug: BugView = {
        id, type, x: a[2] + (b[2] - a[2]) * k, y: a[3] + (b[3] - a[3]) * k, a: mixAngle(a[4] / 100, b[4] / 100, k),
        hp: b[5] / 1000, windup: b[6] / 100, chasing: !!(b[7] & BUG_FLAG.chasing), speed, phase: n.phase, flash: n.flash, squash: n.squash,
        armor: type === 'shell' ? unpackArmor(b[11]) : null, pile: type === 'miner' || type === 'ransomware' ? b[11] : 0,
        attack: type === 'monolith' ? ATTACKS[b[11] - 1] ?? null : null, half: !!(b[7] & BUG_FLAG.half),
      };
      if (b[9] >= 0) {
        bug.gun = { id: WEAPON_IDS[b[9]]!, ...unpackFinish(b[10]), drawn: !!(b[7] & BUG_FLAG.drawn), recoil: n.recoil };
        bug.line = b[7] & BUG_FLAG.aiming ? { length: 0, hot: false } : null;
        bug.ray = n.burning > 0 ? { length: 0, heat: n.heat } : null;
      }
      if (b[8] >= 0) bug.helper = this.scene.bits.some((bit) => bit.id === b[8] && (bit.ally || bit.id === this.id)) ? 'ours' : 'theirs';
      this.scene.bugs.push(bug);
    });
  }
  private addLoot(t: number, dt: number) {
    const prior = previous(this.scene.loot), loot: SceneState['loot'] = [];
    this.loot.visit(t, (id, a, b, k) => {
      const age = (prior(id, loot.length)?.age ?? 0) + dt, x = a[2] + (b[2] - a[2]) * k, y = a[3] + (b[3] - a[3]) * k;
      switch (b[1]) {
        case 0: loot.push({ id, x, y, age, kind: 'token', value: b[4] }); break;
        case 1: loot.push({ id, x, y, age, kind: 'weapon', weapon: WEAPON_IDS[b[4]]!, ...unpackFinish(b[5]) }); break;
        case 2: loot.push({ id, x, y, age, kind: 'ability', ability: ABILITY_IDS[b[4]]! }); break;
        case 5: loot.push({ id, x, y, age, kind: 'armor', armor: ARMOR_IDS[b[4]]!, points: b[5] }); break;
        case 4: loot.push({ id, x, y, age, kind: 'ammo', ammo: AMMO_IDS[b[4]]!, value: b[5] }); break;
        case 6: loot.push({ id, x, y, age, kind: 'pet', pet: PET_IDS[b[4]]! }); break;
        default: loot.push({ id, x, y, age, kind: 'patch', patch: PATCH_IDS[b[4]]! });
      }
    });
    this.scene.loot = loot;
  }

  private addBoxes(dt: number) {
    if (this.me?.opening) this.opening = Math.min(1, this.opening + dt / BOXES.seconds);
    const prior = previous(this.scene.boxes);
    this.scene.boxes = this.boxes.map(([id, x, y, state], i) => {
      // One that was already open when it came into view does not open again.
      const before = prior(id, i)?.k ?? (state === 2 ? 1 : 0), k = state === 2 ? Math.min(1, before + dt / 0.25) : 0;
      return { id, x, y, k, busy: state === 1 };
    });
  }
  /** Bullets are only for show here: the server decides who was hit. */
  private fly(dt: number) {
    const { world } = this, s = this.scene; s.bullets = [];
    if (!this.flying.length) return;
    // The targets stay put during every substep of every bullet on this frame.
    for (let i = 0; i < s.bugs.length; i++) this.radii[i] = radiusOf(s.bugs[i]!) + 4;
    let kept = 0;
    bullets: for (const q of this.flying) {
      if ((q.left -= dt) <= 0) continue;
      const n = Math.max(1, Math.ceil((Math.hypot(q.vx, q.vy) * dt) / 10)), dx = (q.vx * dt) / n, dy = (q.vy * dt) / n;
      const bug = s.bugs.some((b) => b.id === q.by);
      for (let i = 0; i < n; i++) {
        q.x += dx; q.y += dy;
        if (world.insideWall(q.x, q.y) || this.touches(q, bug)) {
          s.fx.push({ e: { k: 'spark', x: q.x, y: q.y }, age: 0, life: LIFE.spark, seed: Math.random() * 6 });
          continue bullets;
        }
      }
      s.bullets.push({ x: q.x, y: q.y, a: Math.atan2(q.vy, q.vx), mine: q.by === this.id, ours: q.ours, cold: q.cold });
      this.flying[kept++] = q;
    }
    this.flying.length = kept;
  }
  private touches(q: Bullet, bug: boolean): boolean {
    const { bits, bugs } = this.scene, reach = BIT_RADIUS + 4;
    for (const b of bits) if (Math.abs(b.x - q.x) < reach && b.id !== q.by && !(b.ally && q.by === this.id) && Math.hypot(b.x - q.x, b.y - q.y) < reach) return true;
    // Bugs do not hurt each other.
    for (let i = 0; i < bugs.length; i++) {
      const b = bugs[i]!, r = this.radii[i]!;
      if (Math.abs(b.x - q.x) >= r || b.id === q.by || (bug && !b.helper) || (b.helper === 'ours' && q.by === this.id)) continue;
      if (Math.hypot(b.x - q.x, b.y - q.y) < r) return true;
    }
    return false;
  }
}

/**
 * The firing range of the city: a minute of targets with the weapon of the week, the same one for everybody, and practice without a clock with any weapon. It is a match with nobody else in it, so what one
 * learns here is how it is on the island. The record of each week is for the board of one's city, where bots have theirs, and gives nothing else.
 */
import { dealt, weekOf, weekStart } from './challenges.ts';
import { SEATS, hash, neighbourAt } from './city.ts';
import { AMMO, type Look, type WeaponId } from './content.ts';
import { ammoOf, type Held } from './gun.ts';
import { Rng, TAU } from './math.ts';
import { PRESS, TICK_RATE, type InputTick } from './protocol.ts';
import { Sim } from './sim/sim.ts';
import type { Bit } from './sim/types.ts';
import { steer, type Playable } from './tape.ts';

const DAY = 86_400_000, STEP = 1 / TICK_RATE;
export const RANGE = {
  /** What a round lasts, after the seconds in which one gets ready. */ seconds: 60, ready: 3,
  /** Open ground on the coast, far from anything that could get in the way. The tests check that it stays so. */ x: 12_480, y: 10_200,
  /** How far from the middle one can walk in a round and in practice, and where targets can be: what fits in the picture of any screen, with what covers it at the bottom. */ box: [70, 60], yard: [320, 330], sight: [285, 320, 250],
  /** Targets at once, seconds until another one takes the place of each, and how far apart they are. */ up: 4, pause: 0.5, apart: 90,
  /** Damage that each one takes: in practice, as much as a bit. */ hp: 36, practice: 100,
  /** How far a moving one goes to each side. */ stroll: 75,
  /** Milliseconds more than a round lasts in which it can arrive, and less. Pages are never exactly on time, but whoever slows the game down to aim better does not get in. */ late: 30_000, early: 2000,
} as const;
/** What there can be: what each one is worth, how far it is, how fast it goes from 0 to 1 and the seconds that it stays. */
export interface TargetSpec { points: number; from: number; to: number; pace: number; stays: number }
export const TARGETS = {
  near: { points: 1, from: 130, to: 190, pace: 0, stays: 4 },
  strolling: { points: 2, from: 140, to: 200, pace: 0.55, stays: 5 },
  far: { points: 2, from: 245, to: 300, pace: 0, stays: 5 },
  running: { points: 3, from: 235, to: 290, pace: 0.9, stays: 6 },
} as const satisfies Record<string, TargetSpec>;
export type TargetKind = keyof typeof TARGETS;
const KINDS = Object.keys(TARGETS) as TargetKind[];
/** They are told apart by their shape and their colour, besides what they are worth. */
const LOOKS: Record<TargetKind, Look> = { near: { shape: 'cube', color: 0, eyes: 'dots', hat: 'none' }, strolling: { shape: 'ball', color: 3, eyes: 'dots', hat: 'none' }, far: { shape: 'cube', color: 1, eyes: 'dots', hat: 'none' }, running: { shape: 'ghost', color: 5, eyes: 'dots', hat: 'none' } };

export interface Target { bit: Bit; kind: TargetKind; /** Where it walks around, and which way. */ x: number; y: number; dx: number; dy: number; /** Seconds until it goes or, when it is not there, until it comes. */ left: number }
export interface RangeOptions { seed: number; weapon: WeaponId; trait?: Held['trait'] | undefined; look?: Look | undefined; /** Whether it is a round. Otherwise it never ends. */ timed: boolean }

/** A round, or practice. What happens only depends on the options and on what is pressed. */
export class Range implements Playable {
  readonly sim: Sim; readonly me: Bit; readonly targets: Target[]; readonly timed: boolean; points = 0; /** Targets that have fallen. */ down = 0; ticks = 0;
  /** Only for the targets, so that shooting more or less does not change where the next one is. */
  private rng: Rng; private deck: TargetKind[] = [];
  constructor({ seed, weapon, trait, look, timed }: RangeOptions) {
    this.timed = timed; this.rng = new Rng(seed ^ 0x2f6e);
    const sim = (this.sim = new Sim({ seed, bugs: false, events: { deleted: (b) => this.fell(b) } })); sim.vehicles = [];
    this.me = sim.spawn({ name: '', ...(look ? { look } : {}), weapon: { id: weapon, skin: 'stock', ...(trait ? { trait } : {}) } }); Object.assign(this.me, { x: RANGE.x, y: RANGE.y, a: -TAU / 4, shield: 0 });
    this.targets = Array.from({ length: RANGE.up }, (_, i) => { const bit = sim.spawn({ name: '' }); bit.gone = true; bit.respawn = Infinity; return { bit, kind: 'near', x: 0, y: 0, dx: 0, dy: 0, left: (timed ? RANGE.ready : 0.3) + i * 0.15 }; }); sim.fx = []; this.fill();
  }
  /** Seconds of the round that are left. While one gets ready, they are all still to come. */
  get left() { return this.timed ? Math.min(RANGE.seconds, RANGE.ready + RANGE.seconds - this.ticks * STEP) : Infinity; }
  /** Seconds until it starts. */
  get wait() { return this.timed ? Math.max(0, RANGE.ready - this.ticks * STEP) : 0; }
  get over() { return this.timed && this.ticks >= ROUND_TICKS; }

  /** What the target that is this bit is worth, or 0 if it is none. */
  worth(id: number) { const o = this.targets.find((t) => t.bit.id === id); return o ? TARGETS[o.kind].points : 0; }

  /** What one can do here: walk inside the box, shoot and reload. */
  allow([x, y, a, press]: InputTick): InputTick {
    const [wide, deep] = this.timed ? RANGE.box : RANGE.yard, dx = this.me.x - RANGE.x, dy = this.me.y - RANGE.y;
    return [(dx >= wide && x > 0) || (dx <= -wide && x < 0) ? 0 : x, (dy >= deep && y > 0) || (dy <= -deep && y < 0) ? 0 : y, a, this.wait > 0 ? 0 : press & (PRESS.fire | PRESS.reload)];
  }
  tick(q: InputTick) {
    if (this.over) return; const { sim, me } = this; steer(sim, me, this.allow(q)); for (const o of this.targets) this.move(o);
    sim.step(STEP); this.ticks++; this.fill();
    // Nothing that falls stays there: it is not a place to pick things up.
    sim.loot.length = 0;
  }
  /** There are always bullets left, but one has to reload. */
  private fill() { for (const w of [this.me.weapon, this.me.base]) { const kind = ammoOf(w.id); if (kind) this.me.ammo[kind] = AMMO[kind].max; } }
  private fell(b: Bit) { const o = this.targets.find((t) => t.bit === b); if (!o) return; this.points += TARGETS[o.kind].points; this.down++; o.left = RANGE.pause; }

  private move(o: Target) {
    const { bit } = o; o.left -= STEP; if (bit.gone) { if (o.left <= 0) this.stand(o); return; }
    // In practice they only leave when they fall.
    if (o.left <= 0 && this.timed) { bit.gone = true; o.left = RANGE.pause; this.sim.emit(bit.x, bit.y, { k: 'puff', x: bit.x, y: bit.y }); return; }
    const { pace } = TARGETS[o.kind]; if (pace) { const gone = (bit.x - o.x) * o.dx + (bit.y - o.y) * o.dy; if (gone > RANGE.stroll) { o.dx = -o.dx; o.dy = -o.dy; } }
    bit.mx = o.dx * pace; bit.my = o.dy * pace; bit.a = Math.atan2(this.me.y - bit.y, this.me.x - bit.x);
  }
  /** Puts another one where this one was missing. All of them come out as many times, like cards, so no round is better than another. */
  private stand(o: Target) {
    const { rng, sim } = this; if (!this.deck.length) { this.deck = [...KINDS]; for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j]!, this.deck[i]!]; } }
    const kind = this.deck.pop()!, { from, to, stays } = TARGETS[kind], [x, y] = this.spot(from, to), a = Math.atan2(y - RANGE.y, x - RANGE.x) + (rng.chance(0.5) ? 1 : -1) * (TAU / 4), { bit } = o;
    Object.assign(o, { kind, x, y, dx: Math.cos(a), dy: Math.sin(a), left: stays });
    // Nothing of the one before is left. What a weapon can do to somebody has to be here.
    Object.assign(bit, { x, y, vx: 0, vy: 0, kx: 0, ky: 0, mx: 0, my: 0, look: LOOKS[kind], hp: this.timed ? RANGE.hp : RANGE.practice, calm: 0, shield: 0, frost: 0, frozen: 0, immune: 0, chills: 0, pull: null, gone: false }); sim.halo(bit, 50, '#ffffff');
  }
  /** Somewhere so far from the middle, in the picture and away from the others. */
  private spot(from: number, to: number): [number, number] {
    const [wide, up, low] = RANGE.sight; let x = RANGE.x, y = RANGE.y - from;
    for (let i = 0; i < 40; i++) { const a = this.rng.range(0, TAU), d = this.rng.range(from, to), dx = Math.cos(a) * d, dy = Math.sin(a) * d; if (Math.abs(dx) > wide || dy < -up || dy > low) continue; x = RANGE.x + dx; y = RANGE.y + dy; if (this.targets.every(({ bit }) => bit.gone || Math.hypot(bit.x - x, bit.y - y) > RANGE.apart)) break; }
    return [x, y];
  }
}
export const ROUND_TICKS = (RANGE.ready + RANGE.seconds) * TICK_RATE;

/* ---------- The week ---------- */
/** What a round comes to with each weapon for somebody who shoots well without being one of the best, which is what bots are measured by. Blades are not here: nobody gets to the targets with them. */
export const PAR = { pistol: 78, shotgun: 41, rifle: 61, raygun: 85, sniper: 49, smg: 62, double: 31, burst: 88, freezer: 70, laser: 70 } as const satisfies Partial<Record<WeaponId, number>>;
export type RangeWeapon = keyof typeof PAR;
const GUNS = Object.keys(PAR) as RangeWeapon[];
/** The same one for everybody from Monday to Sunday. All of them come out before any does again. */
export const rangeWeapon = (week: number): RangeWeapon => GUNS[dealt(GUNS.length, week, 41)]!;
/** The best round of a bot of a city so far this week, or null before its first one. Like those of people, it can only go up. */
export function botRecord(city: number, seat: number, now: number): number | null {
  const week = weekOf(now), { since } = neighbourAt(city, seat, now), own = new Rng(hash(`range ${city} ${seat} ${since}`)), rng = new Rng(hash(`range ${city} ${seat} ${since} week ${week}`)), skill = 0.35 + own.next() * 0.8, par = PAR[rangeWeapon(week)]; let best: number | null = null;
  for (let n = 1 + Math.floor(rng.next() * 6); n > 0; n--) { const at = weekStart(week) + rng.next() * 7 * DAY, points = Math.round(par * skill * rng.range(0.7, 1)); if (at <= now && at >= since) best = Math.max(best ?? 0, points); }
  return best;
}

/* ---------- The board ---------- */
/** A person of the city that lets the others see them. Without a round this week, `points` is null. */
export interface Marksman { seat: number; name: string; look: Look; points: number | null }
/** What the server says: only the people. Whoever draws it puts a bot in every other seat, as in the city. Without a seat, `city` and `seat` are null and there are no people. */
export interface RangeState { city: number | null; seat: number | null; /** Whether the others see them, and so their record. */ shown: boolean; /** One's own best round of this week. */ best: number | null; people: readonly Marksman[]; /** The time of the server. */ now: number }
export interface Ranked { seat: number; name: string; look: Look; points: number; bot: boolean; own: boolean; place: number }
/** Everybody with a round this week, from the best. Of two with the same the person goes first. Whoever does not live in a city is among the bots of one that does not exist, as on the page of the city. */
export function rangeBoard(s: RangeState, me: { name: string; look: Look }, now = s.now): Ranked[] {
  const city = s.city ?? 0, own = s.seat ?? 1, all = Array.from({ length: SEATS }, (_, seat): Omit<Ranked, 'place'> | null => {
    const is = (o: { name: string; look: Look }, points: number | null, bot = false) => (points === null ? null : { seat, name: o.name, look: o.look, points, bot, own: seat === own });
    if (seat === own) return is(me, s.best); const p = s.people.find((o) => o.seat === seat); if (p) return is(p, p.points); return is(neighbourAt(city, seat, now), botRecord(city, seat, now), true);
  });
  return all.filter((r) => r !== null).sort((a, b) => b.points - a.points || Number(a.bot) - Number(b.bot) || a.seat - b.seat).map((r, i) => ({ ...r, place: i + 1 }));
}

/**
 * Defending one's own plot from waves of bugs, alone. It is the simulation of the island on another ground, with the basic weapons that everybody has, so what makes the difference is what there is at home. A round
 * only depends on its seed, on the plot and on what is pressed: that is how the server plays it again. Every number of it is here, and those of turrets in defences.ts. See "Waves" in docs/design.md.
 */
import { AMMO, BUGS, type AbilityId, type BugId, type BugSpec, type Look, type WeaponSkin } from './content.ts';
import { DEFENCES, defenceLevel, isDefence, type DefenceId, type Gunning, type Lobbing, type Slowing } from './defences.ts';
import { ammoOf } from './gun.ts';
import { Rng, TAU, angleTo, lerp } from './math.ts';
import { decayPush, thaw } from './movement.ts';
import { PLOT, type Plot } from './plot.ts';
import { METEOR_SECONDS, TICK_RATE, type InputTick } from './protocol.ts';
import { BITE_WARNING, newBug } from './sim/bugs.ts';
import { Sim } from './sim/sim.ts';
import { fire } from './sim/weapons.ts';
import type { Bit, Bug } from './sim/types.ts';
import { steer, type Playable } from './tape.ts';
import { YARD, Yard, apart, closestIn, middleOf, type Place, type YardPlan } from './yard.ts';
import { METRE } from './world.ts';

const STEP = 1 / TICK_RATE, DAY = 86_400_000;
export const WAVES = {
  /** Seconds until the first one and between the end of one and the next, and the most that one waits for the last of it to fall. */ ready: 8, pause: 7, most: 40,
  /** There are no more. Whoever gets here has won. */ last: 40,
  /** Minutes that a round can last, whatever happens: what one has held out until then counts. */ minutes: 18,
  /** What the servers stand in the smallest house and how much more in each bigger one, which has more walls to look after, and the part of it that comes back after each wave. */ servers: 300, house: 100, mends: 0.1,
  /** Health of all the bugs of the first wave, and how many times as much each one has as the one before. */ health: 210, grows: 1.19,
  /** At once, at most. From `tough` on they do not come in greater numbers as much as with more health, and bite harder. */ alive: 40, tough: 7, tougher: 1.1, bites: 1.035,
  /** The part of their speed on the island that they have here: a plot is small. */ pace: 0.55,
  /** Seconds until one is back after being deleted. */ back: 4,
  /** The part of all that it stands that what one is next to gets back each second, and from how close. */ repair: 0.1, reach: 62,
  /** Every so many waves there is a big one, with this part of the health of the wave. */ big: 5, share: 0.45,
} as const;
/** What everybody fights with, whatever they have: nothing that is kept can be lost here. */
export const KIT = { weapon: 'pistol', other: 'knife', abilities: ['dash', 'pulse'] } as const satisfies { weapon: string; other: string; abilities: [AbilityId, AbilityId] };

/** What comes: from which wave, how often next to the others, what it does to whatever it bites and how far it goes after somebody who fights. */
interface FoeSpec { from: number; often: number; damage: number; hunts: number; /** How far it shoots. */ shoots?: number; /** It hits everything around it. */ slams?: number }
export const FOES = {
  leak: { from: 1, often: 4, damage: 6, hunts: 60 },
  worm: { from: 2, often: 3, damage: 8, hunts: 60 },
  daemon: { from: 3, often: 3, damage: 9, hunts: 190 },
  shell: { from: 6, often: 2, damage: 15, hunts: 70 },
  trojan: { from: 8, often: 2, damage: 10, hunts: 230, shoots: 215 },
  firewall: { from: 5, often: 0, damage: 34, hunts: 90, slams: 105 },
  goose: { from: 10, often: 0, damage: 26, hunts: 150 },
} as const satisfies Partial<Record<BugId, FoeSpec>>;
export type FoeId = keyof typeof FOES;
const COMMON = (Object.keys(FOES) as FoeId[]).filter((id) => FOES[id].often > 0);
const isFoe = (id: BugId): id is FoeId => Object.hasOwn(FOES, id);

/** All the health that a wave brings. */
export const healthOf = (wave: number) => Math.round(WAVES.health * WAVES.grows ** (wave - 1));
const toughness = (wave: number) => Math.round(Math.max(1, WAVES.tougher ** (wave - WAVES.tough)) * 100) / 100, biteOf = (wave: number) => Math.round(WAVES.bites ** (wave - 1) * 100) / 100;

/** Where a wave comes in, in the plot. */
export type Gate = Place;
interface Coming { kind: FoeId; at: number; gate: Gate; hp: number }
/** A wave, all of it worked out before it comes, so that what one does changes nothing of it. */
export interface Wave { gates: readonly Gate[]; foes: readonly Coming[] }
export function waveOf(yard: Yard, seed: number, wave: number): Wave {
  const rng = new Rng(seed ^ Math.imul(wave, 0x9e3779b1)), N = PLOT.cells, mid = (c: number) => (c + 0.5) * METRE - YARD.half, side = (n: number): Gate => {
    // From the street or from a side: behind there is only the back of the house.
    let at: [number, number] = [0, 0]; for (let i = 0; i < 12; i++) { const c = 3 + Math.floor(rng.next() * (N - 4)); at = n === 0 ? [Math.min(N - 2, c), N - 1] : [n === 1 ? 0 : N - 1, c]; if (yard.isOpen(...at)) break; } return { x: mid(at[0]), y: mid(at[1]) };
  }, first = Math.floor(rng.next() * 3), gates = Array.from({ length: wave < 3 ? 1 : wave < 8 ? 2 : 3 }, (_, i) => side((first + i) % 3));
  const kinds = COMMON.filter((id) => FOES[id].from <= wave), chosen: FoeId[] = []; while (chosen.length < Math.min(3, kinds.length)) { const bag = kinds.filter((id) => !chosen.includes(id)).flatMap((id) => Array<FoeId>(FOES[id].often).fill(id)); chosen.push(rng.pick(bag)); }
  let left = healthOf(wave); const tough = toughness(wave), list: { kind: FoeId; hp: number }[] = [], big: FoeId | null = wave % WAVES.big ? null : wave % (WAVES.big * 2) ? 'firewall' : 'goose';
  if (big) { const hp = Math.round(left * WAVES.share); left -= hp; list.push({ kind: big, hp }); }
  // A worm is two more halves, which have as much as it does between them.
  while (left > 0 && list.length < 200) { const kind = rng.pick(chosen), hp = Math.round(BUGS[kind].hp * tough); list.push({ kind, hp }); left -= hp * (kind === 'worm' ? 2 : 1); }
  const lasts = Math.min(20, 5 + wave * 0.8), foes = list.map(({ kind, hp }, i): Coming => ({ kind, hp, gate: gates[i % gates.length]!, at: kind === big ? lasts * 0.5 : Math.round(((i + rng.next()) / list.length) * lasts * 100) / 100 })).sort((a, b) => a.at - b.at);
  return { gates, foes };
}

/** One of those that attack. `whole` is the health that it came with, and `lane` how far from the middle of the way it goes, so that they do not walk in a line. */
interface Foe { bug: Bug; kind: FoeId; whole: number; think: number; lane: number; prey: Bit | null; /** Seconds until it can shoot again, and shots left. */ rest: number; shots: number; wave: number }
/** Something that stands in the plot and defends it. */
export interface Post { id: number; kind: DefenceId; level: number; bit: Bit; /** What it stands when it is whole. */ whole: number; wait: number }
interface Shell { x: number; y: number; left: number; by: Post }

export interface DefenceOptions {
  seed: number; plan: YardPlan; /** What broke before, today: it is not there. */ broken?: readonly number[]; look?: Look | undefined; skin?: WeaponSkin | undefined;
  /** When they left, in steps, if they did. */ leaves?: number;
}
const LONGEST = WAVES.minutes * 60 * TICK_RATE;
/** The most steps that a round can have. */
export const MOST_TICKS = LONGEST;
/** Browsers do not agree on the last digit of a sine, and in some minutes that would change who falls. After each step everything that moves goes to the closest place of a grid so fine that nobody can see it. What is pressed comes in hundredths, so a speed often falls exactly halfway between two places, where the last digit decides: the border is a little to one side. */
const GRID = 4096, even = (v: number) => Math.floor(v * GRID + 0.4876543) / GRID;

export class Defence implements Playable {
  readonly sim: Sim; readonly yard: Yard; readonly me: Bit; readonly posts: Post[] = [];
  /** What the servers stand, and what they have left. */ readonly whole: number; servers: number;
  /** The one that is here or about to come, from 1, and how many have been held out against. */ wave = 1; held = 0;
  /** Seconds until it comes, or null while it is here. */ wait: number | null = WAVES.ready;
  /** What the servers have just lost, for whoever draws it. */ bitten = 0;
  /** Seconds until whoever defends is back, once deleted. */ back = 0;
  ticks = 0; foes: Foe[] = []; /** What has broken in this round. */ readonly broken: number[] = [];
  private seed: number; private leaves: number; private coming: Wave; private since = 0; private shells: Shell[] = []; private slow = new Float32Array(PLOT.cells ** 2); private left = false; private known = new Map<Bug, Foe>(); /** Nobody bites a captcha: they are all busy with it. Only what hits everything around breaks one. */ private ignored = new Set<Bit>();

  constructor({ seed, plan, broken = [], look, skin = 'stock', leaves = Infinity }: DefenceOptions) {
    this.seed = seed; this.leaves = leaves; this.yard = new Yard(plan); this.servers = this.whole = WAVES.servers + WAVES.house * plan.house;
    const sim = (this.sim = new Sim({ seed, bugs: false, world: this.yard, lead: (dt) => this.lead(dt), events: { deleted: (b) => this.fell(b), hit: (b, _w, damage) => this.press(b, damage) } }));
    this.me = sim.spawn({ name: '', crew: 1, ...(look ? { look } : {}), weapon: { id: KIT.weapon, skin }, abilities: [...KIT.abilities], at: this.door }); this.arm();
    for (const t of plan.things) if (isDefence(t.kind) && !broken.includes(t.id)) {
      const level = defenceLevel(t), whole = DEFENCES[t.kind][level - 1]!.hp, bit = sim.spawn({ name: '', crew: 1, built: true, at: middleOf(t.kind, t) }); Object.assign(bit, { shield: 0, hp: whole, a: TAU / 4, r: t.kind === 'mortar' ? 32 : bit.r }); this.posts.push({ id: t.id, kind: t.kind, level, bit, whole, wait: 0.5 }); if (t.kind === 'captcha') this.ignored.add(bit);
    }
    sim.fx = []; this.muddle(); this.coming = waveOf(this.yard, seed, 1);
  }
  /** In front of the house, on the way that is always free. */
  get door(): Place { const { y, h } = this.yard.servers[0]!; return { x: 0, y: y + h + 50 }; }
  /** The one that is coming, or the one that is here. */
  get gates() { return this.coming.gates; }
  /** Those that are still to fall in this wave, here or on their way. */
  get toFall() { return this.wait === null ? this.foes.length + this.coming.foes.length - this.sent : 0; } private sent = 0;
  get over() { return this.left || this.servers <= 0 || this.held >= WAVES.last || this.ticks >= LONGEST || this.ticks >= this.leaves; }
  /** Whoever goes ends the round, and keeps what they have held out. */
  leave() { this.left = true; }
  /** Of a bug, the part of its health that is left: the strong ones have more than on the island. */
  healthLeft(id: number) { const f = this.foes.find((o) => o.bug.id === id); return f ? Math.max(0, f.bug.hp / f.whole) : 0; }

  private arm() { const { me } = this; me.base = me.weapon; me.found = { id: KIT.other, skin: 'stock' }; }
  /** What makes them stand more only counts for what is built: whoever fights takes from each one the same part of it in the last wave as in the first, so there is always something to do. */
  private press(b: Bit, damage: number) { const q = b.quarrel?.with; if (b !== this.me || q?.kind !== 'bug') return; const f = this.known.get(q); if (f) q.hp -= damage * (toughness(f.wave) - 1); }
  private fell(b: Bit) {
    if (b === this.me) { this.back = WAVES.back; return; } const post = this.posts.find((p) => p.bit === b); if (!post) return; this.broken.push(post.id); this.muddle();
  }
  /** How much slower it is in each cell. */
  private muddle() {
    const N = PLOT.cells, { slow } = this; slow.fill(0); for (const p of this.posts) { if (p.kind !== 'captcha' || p.bit.gone) continue; const s: Slowing = DEFENCES.captcha[p.level - 1]!; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = { x: (i + 0.5) * METRE - YARD.half, y: (j + 0.5) * METRE - YARD.half }; if (apart(at, p.bit) < s.radius) slow[j * N + i] = Math.max(slow[j * N + i]!, s.slow); } }
  }
  private slowAt(x: number, y: number) { const N = PLOT.cells, i = Math.floor((x + YARD.half) / METRE), j = Math.floor((y + YARD.half) / METRE); return i >= 0 && j >= 0 && i < N && j < N ? this.slow[j * N + i]! : 0; }

  tick(q: InputTick) {
    if (this.over) return; const { sim, me } = this; this.bitten = 0; this.clock();
    if (me.gone) { if ((this.back -= STEP) <= 0) { sim.place(me, 0, 0, undefined, { at: this.door }); this.arm(); } } else steer(sim, me, q);
    sim.step(STEP); this.ticks++; for (const p of this.posts) if (!p.bit.gone) this.defend(p); this.land(); this.tend();
    // Nothing that falls stays there, and there are always bullets, but one has to reload.
    sim.loot.length = 0; const kind = ammoOf(KIT.weapon)!; me.ammo[kind] = AMMO[kind].max; this.settle();
  }
  private settle() {
    const { sim } = this, { me } = this; me.x = even(me.x); me.y = even(me.y); me.vx = even(me.vx); me.vy = even(me.vy); me.kx = even(me.kx); me.ky = even(me.ky); me.dashX = even(me.dashX); me.dashY = even(me.dashY);
    for (const m of sim.bugs) { m.x = even(m.x); m.y = even(m.y); m.vx = even(m.vx); m.vy = even(m.vy); m.kx = even(m.kx); m.ky = even(m.ky); m.a = even(m.a); } for (const b of sim.bullets) { b.x = even(b.x); b.y = even(b.y); b.vx = even(b.vx); b.vy = even(b.vy); }
  }

  /* ---------- The waves ---------- */
  private clock() {
    if (this.wait !== null) { if ((this.wait -= STEP) > 0) return; this.wait = null; this.since = 0; this.sent = 0; }
    this.since += STEP; const { foes } = this.coming; while (this.sent < foes.length && foes[this.sent]!.at <= this.since && this.foes.length < WAVES.alive) this.send(foes[this.sent++]!);
    if (this.sent < foes.length || (this.foes.length && this.since < WAVES.most)) return;
    // The ones that are left stay there when the next one comes.
    this.held = this.wave++; this.servers = Math.min(this.whole, this.servers + this.whole * WAVES.mends); this.wait = WAVES.pause; this.coming = waveOf(this.yard, this.seed, this.wave);
  }
  private send({ kind, gate, hp }: Coming) {
    const { sim } = this, { rng } = sim, out = YARD.from, off = rng.range(-26, 26), x = Math.abs(gate.x) > Math.abs(gate.y) ? gate.x + Math.sign(gate.x) * out : gate.x + off, y = Math.abs(gate.x) > Math.abs(gate.y) ? gate.y + off : gate.y + out, bug = newBug(sim, kind, x, y); bug.hp = hp;
    if (bug.gun) { bug.gun.weapon = bug.gun.base = { id: 'smg', skin: bug.gun.weapon.skin }; bug.drawn = true; } sim.bugs.push(bug); sim.emit(x, y, { k: 'puff', x, y }); this.enlist(bug, kind, hp, this.wave);
  }
  private enlist(bug: Bug, kind: FoeId, whole: number, wave: number): Foe { const { rng } = this.sim, f: Foe = { bug, kind, whole, think: rng.next() * 0.25, lane: rng.range(-13, 13), prey: null, rest: 0.6, shots: 0, wave }; this.known.set(bug, f); return f; }

  /* ---------- Those that attack ---------- */
  private lead(dt: number) {
    const { sim } = this; sim.bugs = sim.bugs.filter((m) => !m.gone);
    this.foes = sim.bugs.map((m) => {
      const f = this.known.get(m); if (f) return f;
      // Half a worm has half of the health of the one that it comes from.
      const from = m.whole ? this.known.get(m.whole) : undefined; m.hp = Math.round((from?.whole ?? m.hp * 2) / 2); return this.enlist(m, isFoe(m.type) ? m.type : 'leak', m.hp, from?.wave ?? this.wave);
    });
    if (this.known.size > this.foes.length + 60) this.known = new Map(this.foes.map((f) => [f.bug, f]));
    for (const f of this.foes) this.march(f, dt); this.spread();
  }
  /** They do not all stand on the same place. Each pair is looked at once every three steps. */
  private spread() {
    const { foes } = this; for (let i = 0; i < foes.length; i++) for (let j = i + 1 + ((this.ticks + i) % 3); j < foes.length; j += 3) {
      const a = foes[i]!.bug, b = foes[j]!.bug, room = (a.r + b.r) * 0.8, dx = b.x - a.x, dy = b.y - a.y; if (dx > room || dx < -room || dy > room || dy < -room) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d >= room) continue;
      const k = d > 0.01 ? ((room - d) * 0.3) / d : 0, x = d > 0.01 ? dx * k : 1, y = d > 0.01 ? dy * k : 0, of = b.r / (a.r + b.r); a.x -= x * 2 * of; a.y -= y * 2 * of; b.x += x * 2 * (1 - of); b.y += y * 2 * (1 - of);
    }
  }
  /** Who it goes for: whoever fights, if it sees them close enough, and otherwise what it meets on its way. */
  private preyOf({ bug, kind }: Foe): Bit | null {
    const { sim } = this, { hunts } = FOES[kind]; let best: Bit | null = null, near = Infinity; for (const b of sim.bits) { if (b.gone || b.shield > 0 || this.ignored.has(b)) continue; const d = apart(b, bug) - b.r - bug.r; if (d < (b.built && kind !== 'trojan' ? 34 : hunts) && d < near) { near = d; best = b; } } return best;
  }
  private march(f: Foe, dt: number) {
    const { sim, yard } = this, { bug, kind } = f, spec: FoeSpec = FOES[kind], slowed = 1 - this.slowAt(bug.x, bug.y), pace = WAVES.pace * thaw(bug.frost) * slowed; bug.frost -= dt; bug.recover -= dt * slowed; f.rest -= dt * slowed; if ((f.think -= dt) <= 0) { f.think += 0.25; f.prey = this.preyOf(f); } if (f.prey?.gone) f.prey = null;
    let door = yard.servers[0]!, far = Infinity, at: Place = bug; for (const s of yard.servers) { const p = closestIn(s, bug), d = apart(p, bug); if (d < far) { far = d; door = s; at = p; } }
    const t = f.prey, near = t ? apart(t, bug) - t.r - bug.r : Infinity, home = far < bug.r + 12; let go: Place | null = null, look: Place;
    if (bug.windup > 0) { look = t ?? at; if ((bug.windup -= dt) <= 0) this.strike(f, home); }
    else if (t && spec.shoots && near < spec.shoots && yard.sees(bug, t)) { look = t; if (near > spec.shoots * 0.8) go = t; if (f.rest <= 0) { if (!f.shots) f.shots = 4; bug.a = Math.atan2(t.y - bug.y, t.x - bug.x); this.shoot(f); f.rest = --f.shots ? 0.13 : 1.9; } }
    else if (t && near < 12) { look = t; this.wind(f); }
    else if (t) { look = go = t; }
    else if (home) { look = at; this.wind(f); }
    else { const n = yard.next(bug), dx = n.x - bug.x, dy = n.y - bug.y, d = Math.sqrt(dx * dx + dy * dy) || 1; look = go = { x: n.x - (dy / d) * f.lane, y: n.y + (dx / d) * f.lane }; }
    const dx = look.x - bug.x, dy = look.y - bug.y, off = angleTo(bug.a, Math.atan2(dy, dx)), { turn }: BugSpec = BUGS[kind]; bug.a += turn ? Math.max(-turn * dt, Math.min(turn * dt, off)) : off * Math.min(1, dt * 7); bug.target = t;
    if (go) { const gx = go.x - bug.x, gy = go.y - bug.y, d = Math.sqrt(gx * gx + gy * gy) || 1, speed = BUGS[kind].speed * pace; bug.vx = lerp(bug.vx, (gx / d) * speed, dt * 7); bug.vy = lerp(bug.vy, (gy / d) * speed, dt * 7); } else { const k = 1 - Math.min(1, dt * 9); bug.vx *= k; bug.vy *= k; }
    bug.x += (bug.vx + bug.kx) * dt; bug.y += (bug.vy + bug.ky) * dt; decayPush(bug, dt);
    // Nobody goes into the house.
    const p = closestIn(door, bug), ox = bug.x - p.x, oy = bug.y - p.y, d = Math.sqrt(ox * ox + oy * oy), r = Math.min(bug.r, 30); if (d < r) { if (d > 0) { bug.x = p.x + (ox / d) * r; bug.y = p.y + (oy / d) * r; } else bug.y = door.y + door.h + r; }
  }
  /** It warns before it bites, and the big ones more. */
  private wind({ bug, kind }: Foe) { if (bug.recover > 0) return; const { slams }: FoeSpec = FOES[kind], left = slams ? 0.9 : BITE_WARNING; bug.windup = left; if (slams) this.sim.emit(bug.x, bug.y, { k: 'warn', x: bug.x, y: bug.y, r: slams, c: '#ff6a5a', left }); }
  private strike({ bug, kind, prey, wave }: Foe, home: boolean) {
    const { sim } = this, { slams, damage }: FoeSpec = FOES[kind], hit = damage * biteOf(wave) * (bug.whole ? 0.5 : 1); bug.recover = slams ? 1.4 : 0.7;
    const hurt = (b: Bit) => { if (!sim.hurt(b, hit, bug) || b.built) return; const d = apart(b, bug) || 1, k = slams ? 460 : 200; b.kx += ((b.x - bug.x) / d) * k; b.ky += ((b.y - bug.y) / d) * k; };
    if (slams) { sim.ring(bug.x, bug.y, slams, '#ffffff', true); for (const b of sim.bits) if (!b.gone && apart(b, bug) < slams + b.r) hurt(b); } else if (prey) { if (apart(prey, bug) < bug.r + prey.r + 26) hurt(prey); return; }
    if (!home) return; this.servers = Math.max(0, this.servers - hit); this.bitten += hit; const p = closestIn(this.yard.servers.reduce((a, b) => (apart(closestIn(a, bug), bug) <= apart(closestIn(b, bug), bug) ? a : b)), bug); sim.emit(p.x, p.y, { k: 'spark', x: p.x, y: p.y });
  }
  private shoot({ bug, kind, wave }: Foe) { const { sim } = this, from = sim.bullets.length; fire(sim, bug, bug.gun!.weapon); for (const b of sim.bullets.slice(from)) b.damage = (FOES[kind].damage * biteOf(wave)) / 2; }

  /* ---------- Those that defend ---------- */
  private defend(p: Post) {
    p.bit.calm = 0; if (p.kind === 'captcha') return; if ((p.wait -= STEP) > 0) return; const { bit } = p, { sim } = this, s: Gunning & Partial<Lobbing> = DEFENCES[p.kind][p.level - 1]!, { near = 0, radius = 0 } = s;
    const list = sim.targets(bit, s.range + 60).filter((o) => { const d = apart(o, bit); return d < s.range + o.r && d > near; }); if (!list.length) { p.wait = 0.15; return; }
    if (p.kind === 'mortar') {
      // Where there are the most together.
      let best = list[0]!, most = 0; for (const o of list) { let n = 0; for (const q of list) if (apart(o, q) < radius) n++; if (n > most) { most = n; best = o; } }
      const x = even(best.x + best.vx * METEOR_SECONDS * 0.8), y = even(best.y + best.vy * METEOR_SECONDS * 0.8); this.shells.push({ x, y, left: METEOR_SECONDS, by: p }); bit.a = Math.atan2(y - bit.y, x - bit.x); p.wait = s.every; sim.emit(bit.x, bit.y, { k: 'flash', x: bit.x, y: bit.y, a: bit.a, o: bit.id }); sim.emit(x, y, { k: 'meteor', x, y, r: radius }); return;
    }
    // Whoever is closest to the servers.
    const from = list.map((o) => ({ o, d: this.yard.servers.reduce((m, b) => Math.min(m, apart(closestIn(b, o), o)), Infinity) })).sort((a, b) => a.d - b.d || a.o.id - b.o.id), it = from.find(({ o }) => this.yard.sees(bit, o))?.o; if (!it) { p.wait = 0.15; return; }
    const speed = 800, ahead = (apart(it, bit) / speed) * 0.9, a = Math.atan2(it.y + it.vy * ahead - bit.y, it.x + it.vx * ahead - bit.x), x = bit.x + Math.cos(a) * 26, y = bit.y + Math.sin(a) * 26; bit.a = a; p.wait = s.every;
    sim.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, left: (s.range + 40) / speed, age: 0, damage: s.damage, by: bit, weapon: 'smg' }); sim.emit(bit.x, bit.y, { k: 'shot', x, y, a, w: 'smg', o: bit.id });
  }
  private land() {
    if (!this.shells.length) return; const due = this.shells.filter((q) => (q.left -= STEP) <= 0); if (!due.length) return; this.shells = this.shells.filter((q) => q.left > 0);
    for (const { x, y, by } of due) { const { damage, radius } = DEFENCES.mortar[by.level - 1]!; for (const o of this.sim.targets(by.bit, 2000)) if (apart(o, { x, y }) < radius + o.r * 0.5) this.sim.hurt(o, damage, by.bit); }
  }
  /** What one stands next to gets better, if nobody has hurt them for a moment. */
  private tend() {
    const { me } = this; if (me.gone || me.calm < 1.5) return; for (const p of this.posts) if (!p.bit.gone && p.bit.hp < p.whole && apart(p.bit, me) < WAVES.reach + p.bit.r) p.bit.hp = Math.min(p.whole, p.bit.hp + p.whole * WAVES.repair * STEP);
  }
}

/* ---------- What is kept of it ---------- */
/** What breaks is whole again the next day, which begins at 00:00 UTC. */
export const wavesDay = (now: number) => Math.floor(now / DAY);
/** The best round of an account, in waves, and what has broken today: numbers of things of its plot. */
export interface WaveState { best: number; broken: readonly number[] }
export const NO_WAVES: WaveState = { best: 0, broken: [] };
/** What is still broken of what there is. */
export const stillBroken = ({ things }: Pick<Plot, 'things'>, broken: readonly number[]) => broken.filter((id) => things.some((t) => t.id === id && isDefence(t.kind)));

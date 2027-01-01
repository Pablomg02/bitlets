/** What a bot works out before it acts. Pure calculations, with nothing a person on the island could not see too. */
import { BOMB_VEST, BUGS, PATCHES, UPGRADES, WEAPONS, WIELD, rateOf, gunStats, type Gun, type Weapon } from '../content.ts';
import { dropOnDeletion } from '../economy.ts';
import { TAU, clamp } from '../math.ts';
import { backOf, type Held } from '../gun.ts';
import { BIT_RADIUS, walkSpeed } from '../movement.ts';
import { share, toughnessOf } from './kinds.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import { inHands, prefers } from './weapons.ts';
import type { Bit, Bug } from './types.ts';

export type Foe = Bit | Bug;
type Point = { x: number; y: number };
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const facing = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
/** Nobody can fight what it cannot see. */
export const hidden = (o: Foe) => o.kind === 'bit' && isHidden(o);

/** The least a fight lasts. Whoever runs out before has to reload in the middle of it. */
const FIGHT_SECONDS = 2;
/** Being frozen is worse than what it hurts, and a ray is seldom on the same one all the time. */
const power = (id: Gun) => { const { damage, pellets = 1, magazine = Infinity, chill, heat } = gunStats(id); return (heat ? (damage + heat.most) / 2 : damage) * (chill ? 1.4 : 1) * pellets * Math.min(rateOf(id), magazine / FIGHT_SECONDS); };
/** Damage per second that a weapon does on average at that distance to somebody who moves. */
export function dpsAt(id: Gun, d: number, r = BIT_RADIUS): number {
  const w = gunStats(id), most = power(id);
  if (w.kind === 'melee') return d < w.range + r ? most * 0.9 : 0;
  if (d > w.range) return 0;
  if (w.kind === 'beam' || w.kind === 'ray') return most * 0.85;
  // Whoever sees the line moves out of it: many shots miss.
  if (w.sight) return most * 0.7;
  return (most * Math.min(1, (r + 4) / Math.max(1, d * w.spread!))) / (1 + (d / w.speed!) * 1.5);
}
/** The same for whoever suffers it, who also fears a blade that is about to arrive. */
function dangerAt(id: Gun, d: number): number {
  const w = gunStats(id); if (w.kind !== 'melee') return dpsAt(id, d);
  return (w.damage / w.cooldown) * clamp(1 - (d - w.range - BIT_RADIUS) / 150, 0, 1);
}

/** Where somebody likes to fight does not change with the upgrades: they make the same weapon better. Going by the numbers, bots with a better one would stand further away and lose. */
const plain = (g: Gun): Gun => (typeof g === 'string' || !g.mk ? g : { id: g.id, ...(g.trait ? { trait: g.trait } : {}) });
const nameOf = (g: Gun) => (typeof g === 'string' ? g : g.trait ? `${g.id}+${g.trait}` : g.id), spots = new Map<string, number>();
/** The distance at which `mine` has the greatest advantage over `theirs`. */
export function bestDistance(mine: Gun, theirs: Gun): number {
  const key = `${nameOf(mine)} ${nameOf(theirs)}`, known = spots.get(key); if (known !== undefined) return known; mine = plain(mine); theirs = plain(theirs);
  let best = 0, most = -Infinity;
  for (let d = 40; d <= 700; d += 10) { const v = dpsAt(mine, d) * 1.05 - dangerAt(theirs, d); if (dpsAt(mine, d) > 0 && v > most) { most = v; best = d; } }
  // Blades need to be well inside their reach, because the other one moves too.
  if (gunStats(mine).kind === 'melee') best = gunStats(mine).range * 0.75;
  spots.set(key, best);
  return best;
}
/** The most damage per second each weapon does at the distance it likes. */
const PEAK = new Map<Weapon, number>();
export function peak(g: Gun) { const w = gunStats(g); let n = PEAK.get(w); if (n === undefined) PEAK.set(w, (n = Math.max(...[40, 80, 120, 160, 200, 240].map((d) => dpsAt(g, d))))); return n; }

/** Health and armour, which everybody can see. */
export const lifeOf = (b: Bit) => Math.max(1, b.hp) + (b.armor?.points ?? 0);
/** Damage it takes to delete a bit. The patches only count for oneself: nobody else can see them. */
export function toughness(b: Bit, own: boolean): number {
  let hp = lifeOf(b) + (own ? b.patches.filter((p) => p === 'patch').length * PATCHES.patch.heal * 0.8 : 0);
  if (b.vest) hp /= BOMB_VEST.damageTaken;
  if (b.encrypt > 0) hp /= PATCHES.encrypt.damageTaken;
  return hp;
}

/** How a fight between two bits would go: 1 is even, 2 is twice as good for `b`. */
export function edge(b: Bit, o: Bit): number {
  const d = clamp(gap(b, o), 40, 400), rate = (x: Bit, y: Bit) => {
    // Halfway between where they are and where whoever attacks would like to be.
    const like = bestDistance(x.weapon, y.weapon); return (dpsAt(x.weapon, d) + dpsAt(x.weapon, like) * 2) / 3 + 1;
  };
  return (toughness(b, true) / rate(o, b)) / (toughness(o, false) / rate(b, o));
}
export const oddsOf = (e: number) => (e * e) / (1 + e * e);

/** Seconds of shooting that a bug takes, and the damage it does meanwhile to somebody who does not dodge. */
export function bugCost(b: Bit, m: Bug): { seconds: number; damage: number } {
  const w = inHands(b), most = w === gunStats(b.weapon) ? peak(b.weapon) : w.damage / w.cooldown, seconds = toughnessOf(m) / Math.max(1, most), spec = BUGS[m.type], big = m.r > 30;
  if (m.gun) {
    const theirs = gunStats(m.gun.weapon), { burst, rest, draw, line = 0 } = WIELD[m.gun.weapon.id]!, each = theirs.heat ? (theirs.damage + theirs.heat.most) / 2 : theirs.damage;
    return { seconds, damage: Math.max(0, seconds - draw - line) * ((burst * each * (theirs.pellets ?? 1) * 0.6) / (burst * theirs.cooldown + rest + line)) };
  }
  const free = w.kind === 'melee' ? 0 : big ? 6 : 1.6;
  return { seconds, damage: Math.max(0, seconds - free) * ((spec.damage * share(m)) / (big ? 1.9 : 1)) };
}

/** What a weapon that somebody else carries is worth to it. */
export const covets = (b: Bit, w: Held) => { const { price = 0 }: Weapon = WEAPONS[w.id]; return prefers(b, w) ? (price + UPGRADES.reduce((n, u) => n + (w.mk && u.mk <= w.mk ? u.price : 0), 0)) * 0.5 : 0; };
/** What deleting a bit would leave. */
export function prizeOf(b: Bit, o: Bit): number {
  return 22 + dropOnDeletion(o.tokens) + covets(b, o.weapon);
}

/** The best direction to run from everybody in `from`: far from them, with something in between if possible, and never into a dead end. */
export function escape(sim: Sim, b: Bit, from: readonly Point[], last: number): number {
  let best = last, most = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, room = Math.min(260, sim.world.cast(b.x, b.y, a, 260)); if (room < 70) continue;
    const at = { x: b.x + Math.cos(a) * (room - 24), y: b.y + Math.sin(a) * (room - 24) };
    if (!sim.world.free(at.x, at.y, BIT_RADIUS) || !sim.world.free(b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, BIT_RADIUS)) continue;
    let v = Math.cos(a - last) * 25;
    for (const o of from) v += (gap(at, o) - gap(b, o)) * (300 / Math.max(120, gap(b, o))) + (gap(b, o) < 600 && !sim.world.sees(at, o) ? 90 : 0);
    if (v > most) { most = v; best = a; }
  }
  return best;
}

export const speedOf = (b: Bit) => walkSpeed(b.weapon, b.overclock > 0, backOf(b), b.armor?.id, b.frost);

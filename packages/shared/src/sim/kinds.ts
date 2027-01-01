/** What makes some bugs different: the armour of the shell, the worm that splits in two, the miner that digs and calls for help and The Overflow that grows. The rest is in bugs.ts. */
import { ARMOR, BUGS, type BugId, type BugSpec } from '../content.ts';
import { HELP, isHelped } from '../errands.ts';
import { angleTo, clamp, lerp } from '../math.ts';
import { absorb, fullArmor, isBetter, remains, type Worn } from './armor.ts';
import { newBug } from './bugs.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Bug } from './types.ts';

const specOf = (m: Bug): BugSpec => BUGS[m.type];
/** Half a worm has half of everything. */
export const share = (m: Bug) => (m.whole ? 0.5 : 1);
export const fullHp = (m: Bug) => specOf(m).hp * share(m);
/** What it drops, which everybody can see: a miner has its pile next to it, and what The Ransomware has taken is written over it. */
export const tokensOf = (m: Bug) => specOf(m).tokens * share(m) + Math.floor(m.pile);
/** How often it drops the rest. */
export const oddsFor = (m: Bug, chance: number) => chance * share(m);

/** How wide it is with so much of its health, from 0 to 1. Everybody can work it out, so it is never sent. */
export const girthOf = (type: BugId, hp: number) => { const { radius, grows }: BugSpec = BUGS[type]; return grows ? lerp(grows.radius, radius, clamp(hp, 0, 1)) : radius; };

/* ---------- The Ransomware and The Overflow ---------- */
/** What somebody has taken from one of the big ones. It is kept for each life, so nobody brings it into the next one. */
export function noteHelp(m: Bug, by: Bit, damage: number) { if (isHelped(m.type)) { m.help ??= new Map(); m.help.set(by.life, (m.help.get(by.life) ?? 0) + Math.min(m.hp, damage)); } }
/** It has fallen: it counts for everybody who has done their part. */
export function thank(m: Bug) { if (m.help && isHelped(m.type)) for (const [life, damage] of m.help) if (damage >= HELP.least * fullHp(m)) { life.helped ??= {}; life.helped[m.type] = (life.helped[m.type] ?? 0) + 1; } m.help = null; }

/* ---------- The shell ---------- */
export const wearFor = (sim: Sim, spec: BugSpec): Worn | null => (spec.wears ? fullArmor(sim.rng.pick(spec.wears)) : null);
/** What a blow takes from it, and how much of that gets to its health. `x` and `y` are where it comes from: if they are its own, from whoever did it. */
export function blow(m: Bug, damage: number, by: Bit | Bug, x: number, y: number): { dealt: number; through: number } {
  const { behind } = specOf(m); if (!behind) return { dealt: damage, through: damage };
  const from = x === m.x && y === m.y ? by : { x, y };
  if (Math.abs(angleTo(m.a, Math.atan2(from.y - m.y, from.x - m.x))) > behind.from) return { dealt: damage * behind.times, through: damage * behind.times };
  return { dealt: damage, through: absorb(m.worn, damage) };
}
/** The armour that falls with it. Whoever gets behind it takes a better piece, because nothing has been spent. */
export const wornBy = (m: Bug): Worn | null => m.worn && remains(m.worn);

/* ---------- The worm ---------- */
/** Splits it, if it still can. The halves do not count as others: what they drop is what the whole one would have dropped, and another worm only comes once both are gone. */
export function split(sim: Sim, m: Bug, by: Bit | null): boolean {
  if (!specOf(m).splits || m.whole) return false;
  m.halves = [1, -1].map((side) => {
    const a = m.a + (Math.PI / 2) * side, half = newBug(sim, m.type, m.x + Math.cos(a) * 8, m.y + Math.sin(a) * 8);
    // They jump apart, and take a moment to bite.
    return Object.assign(half, { whole: m, hp: fullHp(m) / 2, r: m.r * specOf(m).splits!, a: m.a + side * 0.7, kx: Math.cos(a) * 330, ky: Math.sin(a) * 330, homeX: m.homeX, homeY: m.homeY, target: by, chase: by ? 5 : 0, recover: 0.6 });
  });
  sim.bugs.push(...m.halves); return true;
}
/** Whether nothing is left of it: the last half, or any other bug. Only then does it count as deleted. */
export const isLast = (m: Bug) => !m.whole || m.whole.halves!.every((h) => h === m || h.gone);

/* ---------- The miner ---------- */
/** It stops digging when it sees somebody, so waiting next to it is good for nothing. Whoever is hidden, it does not see. */
export function dig(sim: Sim, m: Bug, seconds: number) {
  const { digs } = specOf(m); if (!digs || m.pile >= digs.most) return;
  if (!m.target && !sim.bitsNear(m.x, m.y, digs.alone).some((b) => !isHidden(b))) m.pile = Math.min(digs.most, m.pile + seconds / digs.seconds);
}
/** Everybody hears it. The ones with a weapon and the big ones do not come, and nobody comes for whoever is hidden: it would say where it is. That call is only a noise, and the real one is still to come. */
export function cry(sim: Sim, m: Bug, from: Bit) {
  const { calls } = specOf(m); if (!calls || m.called > 0) return;
  const seen = !isHidden(from); if (!seen && m.echo > 0) return;
  m.echo = calls.echo; sim.emit(m.x, m.y, { k: 'call', x: m.x, y: m.y }); if (!seen) return;
  m.called = calls.seconds;
  for (const o of sim.bugsNear(m.x, m.y, calls.reach)) if (!o.owner && !o.gun && o.r < 30 && o !== m && specOf(o).speed && !o.target) { o.target = from; o.chase = o.called = calls.seconds; }
}
/** How far somebody who has been called can be from who it is after. */
export const callReach = (m: Bug) => (m.called > 0 && specOf(m).speed ? BUGS.miner.calls.reach * 1.4 : 0);

/* ---------- For bots ---------- */
/** What is left to take from it, armour and halves included. */
export const toughnessOf = (m: Bug) => m.hp + (m.worn?.points ?? 0) + (specOf(m).splits && !m.whole ? fullHp(m) : 0);
/** What it is worth to somebody, with the armour in sight. */
export const spoils = (b: Bit, m: Bug) => tokensOf(m) + (m.worn && isBetter(b.armor, remains(m.worn)) ? ARMOR[m.worn.id].price * 0.35 : 0);

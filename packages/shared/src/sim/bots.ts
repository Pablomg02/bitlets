import { ABILITIES, AMMO, ARMOR, BOT_CALM, BOT_LEVELS, BUGS, MARKET, MAX_HP, MEGA, PATCHES, PORTABLE, RINGS, WEAPONS, WEAPON_IDS, gunStats, isBase, isSold, type AbilityId, type BotLevel, type BugSpec, type ItemId, type PatchId, type Ware, type Weapon, type WeaponId } from '../content.ts';
import { costOf } from '../economy.ts';
import { foundOf, isArmed } from '../gun.ts';
import { angleTo, clamp, lerp, type Rng } from '../math.ts';
import { FROST_SECONDS, METEOR_SECONDS } from '../protocol.ts';
import { SQUARE, WORLD_H, WORLD_W, ringAt } from '../world.ts';
import { abilityOut } from './abilities.ts';
import { isBetter, outranks } from './armor.ts';
import { wonOf } from './brought.ts';
import { boxFor, boxNear, openBox, stopOpening } from './boxes.ts';
import { blowReach } from './big.ts';
import { BITE_REACH, BITE_WARNING, SLAM_RADIUS, SLAM_WARNING } from './bugs.ts';
import { catchable, hasPocket } from './jar.ts';
import { spoils, tokensOf } from './kinds.ts';
import { forgives, isRaiding, outOfBlow, raidTarget, raidWay, shareRaid } from './mega.ts';
import { inSmoke } from './patches.ts';
import { atPeace, holdsBack, inTheWay, isAccident, mind, newManners, wrong } from './peace.ts';
import { costFor } from './shop.ts';
import type { Sim } from './sim.ts';
import { bestDistance, covets, bugCost, edge, escape, facing, gap, hidden, lifeOf, oddsOf, prizeOf, speedOf, type Foe } from './tactics.ts';
import { classFor, handle, inHands, mightOf, needs, prefers, tierOf } from './weapons.ts';
import { nextFor } from './upgrades.ts';
import { inwards, isFinal, isSafe, refuge } from './elimination.ts';
import { preyInSight } from './hunt.ts';
import type { Bit, Brain, Loot } from './types.ts';

/** Also for the neighbours of a city. */
export const BOT_NAMES = [
  'Nibble', 'Kernel', 'Segfault', 'Ping', 'Grep', 'Cookie', 'Lambda', 'Null', 'Foo', 'Bar', 'Baz', 'Cache', 'Daisy', 'Regex', 'Pixel', 'Vim', 'Emacs', 'Sudo', 'Chmod', 'Curl',
  'Byte', 'Hash', 'Stack', 'Queue', 'Heap', 'Mutex', 'Pipe', 'Tab', 'Spacebar', 'Caps', 'Glyph', 'Octet', 'Parity', 'Quine', 'Socket', 'Token Ring', 'Umask', 'Whoami', 'Xor', 'Yaml', 'Zip', 'Diff', 'Patchy', 'Lint',
];
export function botName(sim: Sim) {
  const used = new Set(sim.bits.map((b) => b.name)), free = BOT_NAMES.filter((n) => !used.has(n));
  return free.length ? sim.rng.pick(free) : `Bit ${sim.id()}`;
}
export const newBrain = (rng: Rng, level: BotLevel): Brain => ({
  level, skill: BOT_LEVELS[level], wait: rng.range(0, 0.3), side: rng.chance(0.5) ? 1 : -1, goalX: 0, goalY: 0, detour: null, target: null, foe: null, foeFor: 0, fleeing: false, temper: rng.next(),
  slip: 0, seenX: 0, seenY: 0, watched: 0, swerve: 0, alert: false, exit: 0, trick: null, markX: 0, markY: 0, markFor: 0, shy: 0, raid: false, prey: null, hunting: 0, manners: newManners(),
});

const STEER_OFFSETS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7] as const;
/** The direction closest to `dir` that is not blocked right ahead. */
export function steer(sim: Sim, e: { x: number; y: number; r: number }, dir: number, side: number): number {
  for (const o of STEER_OFFSETS) { const d = dir + o * side; if (sim.world.free(e.x + Math.cos(d) * 34, e.y + Math.sin(d) * 34, Math.min(e.r, 34))) return d; }
  return dir;
}

/** Somebody has hurt `b`: it answers, and if it is a person, so do its bot allies. */
export function alarm(sim: Sim, b: Bit, by: Foe) {
  if (by.kind === 'bit') { if (atPeace(sim, b, by) && isAccident(sim, by)) return; wrong(b, by); }
  const warn = (brain: Brain | null) => { if (!brain) return; if (!brain.foe || brain.foe.gone || brain.foe === by || brain.foe.kind === 'bug' || by.kind === 'bit') brain.foe = by; brain.foeFor = 5; };
  if (!forgives(sim, b, by)) warn(b.brain);
  if (!b.brain) for (const o of sim.allies(b)) if (o !== by && o.brain && !o.brain.foe && gap(o, b) < 700) warn(o.brain);
}

export function think(sim: Sim, b: Bit, brain: Brain, dt: number) {
  brain.wait -= dt; brain.foeFor -= dt; brain.shy -= dt;
  if (brain.wait <= 0) { brain.wait = brain.skill.react * sim.rng.range(0.8, 1.4); plan(sim, b, brain); }
  if (b.upload) { b.mx = b.my = 0; b.firing = false; if (!brain.target) return; b.upload = null; }
  if (b.opening) { b.mx = b.my = 0; b.firing = false; if (!brain.target) return; stopOpening(sim, b, null); }
  act(sim, b, brain, dt);
}

/* ---------- What to do ---------- */
function plan(sim: Sim, b: Bit, brain: Brain) {
  const { rng } = sim, { skill } = brain, boss = b.boss, before = brain.target;
  handle(sim, b, brain.target, brain.fleeing);
  if (brain.foeFor <= 0 || (brain.foe && (brain.foe.gone || hidden(brain.foe) || gap(b, brain.foe) > Math.max(700, skill.sight)))) brain.foe = null;
  mind(sim, b, brain);
  brain.alert = rng.chance(skill.dodge); brain.detour = null;
  // Tempting: a rich boss who is about to fall.
  if (boss && !b.traitor && boss.hp < 38 && boss.tokens > 120 && b.hp > 50 && rng.chance(0.06 * skill.react)) { b.traitor = true; brain.foe = boss; brain.foeFor = 9; }

  let foe: Foe | null = brain.foe;
  if (!foe && boss) foe = sim.bugsNear(boss.x, boss.y, 420).find((m) => !m.owner && m.target) ?? null;
  if (!foe || (foe.kind === 'bug' && foe.r > 30)) foe = raidTarget(sim, b, brain) ?? foe;
  // Whoever is uploading does not go looking for trouble.
  // Nor does whoever has in sight a weapon that nobody sells, better than its own.
  if (!b.upload && !isRaiding(sim, brain) && (!foe || foe.kind === 'bug') && !sim.loot.some((l) => l.kind === 'weapon' && !isSold(l.weapon.id) && !isBase(l.weapon.id) && gap(b, l) < fetchReach(b, brain) && fetches(sim, b, brain, l))) {
    const wanted = pickFight(sim, b, brain);
    if (wanted && (!foe || wanted.kind === 'bit')) { foe = wanted; if (foe.kind === 'bit') { brain.foe = foe; brain.foeFor = 6; } }
  }
  // On its way to somebody it does not stop for a bug.
  if (brain.prey && !b.upload && (!foe || foe.kind === 'bug')) { foe = preyInSight(sim, b, brain); brain.foe = foe; if (foe) brain.foeFor = 6; }
  brain.target = foe && !foe.gone && (brain.foe === foe || sim.world.sees(b, foe)) ? foe : null;
  // With the edge about to reach it nothing else matters, except for somebody who is already on top of it.
  const way = refuge(sim, b); if (way?.now && brain.target && !(brain.target.kind === 'bit' && gap(b, brain.target) < 260)) { brain.target = null; brain.foe = null; }
  if (brain.target !== before) { brain.watched = 0; brain.trick = null; }
  brain.fleeing = !!brain.target && !b.traitor && losing(sim, b, brain, brain.target);
  if (brain.fleeing) brain.exit = escape(sim, b, dangers(sim, b, brain.target!), brain.exit);
  patchUp(sim, b, brain);
  if (brain.target) cast(sim, b, brain, brain.target); else if (way) { b.upload = null; if (b.opening) stopOpening(sim, b, null); brain.detour = [way.x, way.y]; } else if (!b.opening && (!b.upload || !stay(sim, b, brain))) errands(sim, b, brain);
  const l = sim.nearLoot(b);
  if (l && worth(b, brain, l)) sim.take(b, l);
}

/** Everybody who could hurt it from where they are. */
const dangers = (sim: Sim, b: Bit, first: Foe): Foe[] => [first, ...sim.bitsNear(b.x, b.y, 450).filter((o) => o !== b && o !== first && !hidden(o) && !sim.sameTeam(o, b))];

/** What gives the most tokens for the time and the risk that it takes. */
function pickFight(sim: Sim, b: Bit, brain: Brain): Foe | null {
  const { skill } = brain, speed = speedOf(b) * 0.75, blind = 1 - skill.judgement, reach = inHands(b).range * 0.8, armed = isArmed(b, b.weapon), mine = 18 + b.tokens;
  let best: Foe | null = null, most = 0;
  const consider = (o: Foe, v: number) => { if (o === brain.target) v *= 1.4; if (v > most && sim.world.sees(b, o)) { most = v; best = o; } };
  for (const o of sim.bitsNear(b.x, b.y, skill.sight)) {
    // Without bullets it only looks for more, and leaks have them.
    if (!armed || o === b || sim.sameTeam(o, b) || hidden(o) || o.shield > 0 || o.truce > 0 || shareRaid(sim, b, o) || holdsBack(sim, b, o)) continue;
    const e = lerp(edge(b, o), b.hp > 60 ? 1.2 : 0.6, blind * 0.7), win = oddsOf(e), eager = 0.5 + brain.temper;
    // Peaceful ones only fight when it is easy or worth a lot.
    if (!isFinal(sim) && win < BOT_CALM.sure - brain.temper * BOT_CALM.temper - Math.min(BOT_CALM.rich, o.tokens / 1200)) continue;
    consider(o, (win * prizeOf(b, o) * eager - (1 - win) * mine) / (3 + Math.max(0, gap(b, o) - reach) / speed + 4 / Math.max(0.3, e)));
  }
  const near = sim.bugsNear(b.x, b.y, skill.sight * 1.2).filter((m) => isSafe(sim, m));
  for (const m of near) {
    // The helpers of other bits are worth nothing.
    if (m.owner || m.type === 'monolith' || (!armed && m.type !== 'leak')) continue;
    // With hardly anything next to it, a miner is not worth the bugs that it calls.
    if (m.type === 'miner' && tokensOf(m) < 40 * skill.judgement) continue;
    // From afar a Trojan looks like a leak to them too.
    const fooled = m.type === 'trojan' && !m.drawn && gap(b, m) > 260;
    const { seconds, damage } = bugCost(b, m), big = m.r > 30, pack = near.filter((o) => o !== m && gap(o, m) < (m.type === 'miner' ? 500 : 220)).length;
    // Dodging works better with the big ones, which warn for longer.
    // Those that carry a weapon are for several: it hurts less, and takes less, with somebody else already at it.
    const others = big && m.gun ? sim.bitsNear(m.x, m.y, 600).filter((o) => o !== b && o.quarrel?.with === m && sim.time - o.quarrel.at < 4).length : 0;
    const pain = (damage * (1 + pack * 0.5) * (1 - skill.dodge * (big ? 0.9 : 0.6))) / (1 + others) ** 2;
    if (pain > lifeOf(b) * 0.8 || (big && b.hp < 60)) continue;
    consider(m, ((fooled ? BUGS.leak.tokens : spoils(b, m)) + (big ? 90 : 0) + (m.gun && !fooled ? covets(b, m.gun.weapon) * 0.5 : 0) - pain * 0.12) / (1 + Math.max(0, gap(b, m) - reach) / speed + seconds));
  }
  return best;
}

/** Whether it is better to run. Whoever judges badly only looks at its own health. */
function losing(sim: Sim, b: Bit, brain: Brain, t: Foe): boolean {
  const { judgement } = brain.skill;
  if (!isArmed(b, b.weapon) && (t.kind === 'bit' || t.type !== 'leak')) return true;
  if (t.kind === 'bug') return b.hp < (t.r > 30 ? 45 : t.gun ? 35 : 22);
  const blade = WEAPONS[t.weapon.id].kind === 'melee';
  // Against a blade, shooting while stepping back is already the best way out.
  if (blade && WEAPONS[b.weapon.id].kind !== 'melee' && b.hp > 20) return false;
  const e = edge(b, t), help = sim.bitsNear(b.x, b.y, 450).filter((o) => o !== b && o !== t && o.firing && !sim.sameTeam(o, b) && Math.abs(angleTo(o.a, facing(o, b))) < 0.4).length;
  const fear = lerp(b.hp < 30 ? 0.5 : 2, e / (1 + help * 0.6), judgement);
  // Turning the back on somebody who is faster and already here only makes it worse.
  const caught = blade && gap(b, t) < 130 && speedOf(t) >= speedOf(b) && !ready(b, 'dash', 'blink', 'cloak', 'pulse');
  return fear < (brain.fleeing ? 0.9 : 0.6) && !(caught && judgement > 0.5);
}

/* ---------- Consumables and abilities ---------- */
const slotOf = (b: Bit, id: AbilityId): 0 | 1 | null => (b.abilities[0] === id && b.cooldowns[0] <= 0 ? 0 : b.abilities[1] === id && b.cooldowns[1] <= 0 ? 1 : null);
const ready = (b: Bit, ...ids: AbilityId[]) => ids.some((id) => slotOf(b, id) !== null);

/** Whether smoke would hide it: not right after giving itself away, nor with blades, nor twice in the same place. */
const smokes = (sim: Sim, b: Bit) => b.exposed <= 0 && b.blades <= 0 && !inSmoke(sim, b);
function patchUp(sim: Sim, b: Bit, brain: Brain) {
  const { craft } = brain.skill, t = brain.target, full = !hasPocket(b), use = (p: PatchId, at?: { x: number; y: number }) => { const i = b.patches.indexOf(p), now = i >= 0 && sim.rng.chance(craft); if (now) sim.usePatch(b, i, at); return now; };
  if (b.hp <= MAX_HP - PATCHES.patch.heal + (full ? 10 : 0)) use('patch');
  const kind = classFor(b); if (kind && b.ammo[kind] < AMMO[kind].pack && (t || full)) use('bullets');
  // Any hit stops it, so it takes a moment of peace.
  const mend = slotOf(b, 'repair'); if (mend !== null && b.hp <= 65 && b.calm > 1 && (!t || gap(b, t) > 420 || !sim.world.sees(b, t)) && sim.rng.chance(craft)) sim.ability(b, mend);
  if (!t) return;
  // One at a time, and never somebody whose weapon it could take: what is in the jar is worth nothing to a bot, but whoever deletes it finds it.
  if (t.kind === 'bug' && !t.gun && !b.caught.length && catchable(sim, b) === t) use('jar');
  if (t.gone) return;
  const d = gap(b, t), { reach, radius } = PATCHES.frost;
  // To get away from whoever is close, or to catch up with whoever keeps away from its blade. It aims where the other one will be.
  if (t.frost <= 0 && !(b.fogged && brain.fleeing) && d < reach + radius * 0.5 && (t.kind === 'bug' ? t.r > 30 && brain.fleeing : t.shield <= 0 && (brain.fleeing ? d < 260 : inHands(b).kind === 'melee' ? d > 130 : d < 200 && WEAPONS[t.weapon.id].kind === 'melee')) && sim.world.sees(b, t)) {
    const lead = FROST_SECONDS * brain.skill.lead; if (use('frost', { x: t.x + brain.seenX * lead, y: t.y + brain.seenY * lead })) return;
  }
  if (t.kind === 'bug') return;
  if (brain.fleeing && b.cloak <= 0 && smokes(sim, b) && d > 90 && b.calm < 3) use('smoke');
  if (b.encrypt <= 0 && b.calm < 1.5) use('encrypt');
  if (b.overclock <= 0 && (brain.fleeing || (d > 120 && d < 500))) use('overclock');
  if (Math.min(...b.cooldowns) > 3) use('reboot');
}

/** Presses the right key at the right moment. */
function cast(sim: Sim, b: Bit, brain: Brain, t: Foe) {
  const { rng } = sim, { craft } = brain.skill, w = gunStats(b.weapon), melee = w.kind === 'melee', d = gap(b, t), at = facing(b, t), bit = t.kind === 'bit' ? t : null;
  const theirs: Weapon | null = bit && gunStats(bit.weapon), blade = theirs?.kind === 'melee', open = sim.world.sees(b, t);
  if (b.ride || brain.trick || b.cloak > 0 || !rng.chance(craft)) return;
  const press = (id: AbilityId) => { const i = slotOf(b, id); return i !== null && sim.ability(b, i); };
  /** They go where the bit aims, so it has to turn first. */
  const aimed = (id: AbilityId, a: number) => { const slot = slotOf(b, id); if (slot === null) return false; brain.trick = { slot, a, left: 0.5 }; return true; };
  const leap = (a: number) => aimed('dash', steer(sim, b, a, brain.side));

  const serious = bit ? bit.shield <= 0 : t.r > 30;
  if (serious && d < 450 && press('helper')) return;
  if (d < ABILITIES.blades.reach + (melee ? 70 : 30) && b.cloak <= 0 && (serious || sim.bugsNear(b.x, b.y, 140).length > 1) && press('blades')) return;

  if (brain.fleeing) {
    if (blade && d < ABILITIES.pulse.reach && press('pulse')) return;
    if (b.blades <= 0 && press('cloak')) return;
    if (d < 420 && aimed('blink', steer(sim, b, brain.exit, brain.side))) return;
    if (d < 420 && leap(brain.exit)) return;
    if (d < 350 && b.calm < 1) press('shield');
    return;
  }
  // About to be hit, with nothing to lose by not shooting for a moment.
  const pressed = bit ? d < theirs!.range && bit.shield <= 0 && b.calm < 1 : b.calm < 0.8;
  if (pressed && open && (b.fireWait > 0.3 || b.hp < 45 || (melee && d > w.range + t.r)) && press('shield')) return;
  if (d < ABILITIES.pulse.reach && (bit ? (!melee && blade) || bit.hp <= ABILITIES.pulse.damage : !melee && t.r < 40 && sim.bugsNear(b.x, b.y, 140).length > 1) && press('pulse')) return;
  if (!open) return;
  // They land around a spot at a fixed distance, a moment later: it aims where the other one will be.
  if (serious && Math.abs(d - ABILITIES.meteors.reach) < 110 && ready(b, 'meteors')) { const lead = METEOR_SECONDS * brain.skill.lead * 0.5; aimed('meteors', Math.atan2(t.y + brain.seenY * lead - b.y, t.x + brain.seenX * lead - b.x)); return; }
  const short = melee || !!w.pellets;
  if (bit && short && d > w.range * (melee ? 1.4 : 0.6) && d < ABILITIES.hook.reach * 0.95 && bit.shield <= 0 && ready(b, 'hook') && brain.watched > 0.15) { const lead = d / 2600; aimed('hook', Math.atan2(t.y + brain.seenY * lead - b.y, t.x + brain.seenX * lead - b.x)); return; }
  if (melee && bit && d > 130) {
    if (!blade && d < 330 && d > 170 && aimed('blink', at)) return;
    if (!blade && d < 300 && leap(at)) return;
    if (d > 200 && d < 480 && b.blades <= 0 && press('cloak')) return;
  }
  if (!melee && blade && d < 110) { const out = escape(sim, b, [t], at + Math.PI); if (aimed('blink', out) || leap(out)) return; }
}

/* ---------- When nobody is around ---------- */
/** The abilities it prefers, by how many duels each one wins in the tournament. */
const TASTE: Record<'melee' | 'other', AbilityId[]> = {
  melee: ['shield', 'cloak', 'hook', 'blink', 'dash', 'blades', 'repair', 'helper', 'meteors', 'pulse'],
  other: ['blades', 'helper', 'dash', 'blink', 'cloak', 'shield', 'pulse', 'meteors', 'hook', 'repair'],
};
function worth(b: Bit, brain: Brain, l: Loot): boolean {
  if (l.kind === 'token') return true;
  if (l.kind === 'patch') return hasPocket(b) && (l.patch !== 'bullets' || classFor(b) !== null);
  if (l.kind === 'pet') return false;
  if (l.kind === 'weapon') return prefers(b, l.weapon);
  if (l.kind === 'armor') return isBetter(b.armor, { id: l.armor, points: l.points - 5 });
  if (l.kind === 'ammo') return l.ammo === needs(b) && b.ammo[l.ammo] < AMMO[l.ammo].max;
  const taste = TASTE[WEAPONS[b.weapon.id].kind === 'melee' ? 'melee' : 'other'];
  return brain.skill.judgement > 0.5 && b.abilities[0] !== l.ability && taste.indexOf(l.ability) < taste.indexOf(b.abilities[1]);
}

/** How far it would go for loot. Twice as far when it needs bullets. */
const fetchReach = (b: Bit, brain: Brain) => (200 + brain.skill.sight * 0.4) * (isArmed(b, b.weapon) ? 1 : 2);
const fetches = (sim: Sim, b: Bit, brain: Brain, l: Loot) => (!l.only || l.only === b) && isSafe(sim, l) && worth(b, brain, l);

/** Still uploading, unless somebody comes too close. */
function stay(sim: Sim, b: Bit, brain: Brain): boolean {
  if (brain.skill.judgement < 0.5) return true;
  const left = b.upload!.total - b.upload!.done, near = sim.bitsNear(b.x, b.y, 380).some((o) => o !== b && !hidden(o) && !sim.sameTeam(o, b) && !atPeace(sim, b, o) && sim.world.sees(b, o));
  if (!near || b.fogged) return true;
  const smoke = b.patches.indexOf('smoke'); if (smoke >= 0 && smokes(sim, b) && left < PATCHES.smoke.seconds + 1 && sim.rng.chance(brain.skill.craft)) { sim.usePatch(b, smoke); return true; }
  if (left < ABILITIES.shield.seconds) { const i = slotOf(b, 'shield'); if (i !== null) sim.ability(b, i); return true; }
  if (left < 3) return true;
  b.upload = null; return false;
}

function errands(sim: Sim, b: Bit, brain: Brain) {
  const { rng } = sim, { skill } = brain;
  let l: Loot | null = null, near = fetchReach(b, brain);
  for (const o of sim.loot) {
    if (Math.abs(o.x - b.x) >= near || Math.abs(o.y - b.y) >= near) continue;
    const d = gap(b, o); if (d < near && fetches(sim, b, brain, o)) { near = d; l = o; }
  }
  if (l) { brain.detour = [l.x, l.y]; return; }
  const raid = raidWay(sim, b, brain); if (raid) { brain.detour = raid; return; }
  if (brain.prey && !b.boss) { brain.detour = [brain.prey.x, brain.prey.y]; return; }
  const box = boxFor(sim, b, 200 + skill.sight * 0.6, skill.judgement > 0.5); if (box) { if (box === boxNear(sim, b)) openBox(sim, b, box); else brain.detour = [box.x, box.y]; return; }
  shop(sim, b, brain); if (brain.detour) return;
  if (!b.boss && !saves(b, brain) && b.tokens > skill.bank * (0.8 + brain.temper * 0.5) && !b.upload && b.calm > 3 && !sim.bitsNear(b.x, b.y, 600 * skill.judgement).some((o) => o !== b && !hidden(o))) { sim.toggleUpload(b); return; }
  if (gap(b, { x: brain.goalX, y: brain.goalY }) < 60 || rng.chance(0.016 * skill.react) || !brain.goalX) roam(sim, b, brain);
}
/** How far in it dares to go, as an index of RINGS. With nothing it hunts by the sea, with something to spend it looks for a machine, and what it carries takes it inwards: more so whoever looks for trouble. */
function nerve(b: Bit, brain: Brain): number {
  const tier = tierOf(b), shielded = (b.armor?.points ?? 0) >= ARMOR.light.points;
  return clamp(Math.floor((tier ? 1 : b.tokens / 80) * (tier > 1 ? 1.4 : 1) + (shielded ? 0.5 : 0) + brain.temper * 0.6), 0, tier ? RINGS.length - 1 : 1);
}
function roam(sim: Sim, b: Bit, brain: Brain) {
  const want = nerve(b, brain), off = (x: number, y: number) => Math.abs(RINGS.indexOf(ringAt(x, y)) - want), here = off(b.x, b.y);
  // Now and then those who dare go to the square, where there is always something to win and somebody to win it from.
  if (want === RINGS.length - 1 && gap(b, SQUARE) < 4000 && sim.rng.chance(0.25)) {
    const a = sim.rng.range(0, Math.PI * 2), d = sim.rng.range(150, 800), x = SQUARE.x + Math.cos(a) * d, y = SQUARE.y + Math.sin(a) * d; if (sim.world.free(x, y, 40)) { brain.goalX = x; brain.goalY = y; return; }
  }
  // Somewhere around that is no further from where it wants to be. Anywhere else if there is no such place.
  for (let i = 0; i < 12; i++) {
    brain.goalX = clamp(b.x + sim.rng.range(-1500, 1500), 120, WORLD_W - 120); brain.goalY = clamp(b.y + sim.rng.range(-1100, 1100), 120, WORLD_H - 120);
    if (sim.world.free(brain.goalX, brain.goalY, 40) && isSafe(sim, { x: brain.goalX, y: brain.goalY }) && (i > 8 || off(brain.goalX, brain.goalY) <= Math.max(0, here - 1))) return;
  }
}

const EXTRAS = { melee: ['frost', 'smoke'], other: ['encrypt', 'smoke'] } as const satisfies Record<string, PatchId[]>;
/** The weapons of the machine, from worst to best. */
const SOLD = WEAPON_IDS.filter(isSold).sort((a, b) => WEAPONS[a].tier - WEAPONS[b].tier);
/** What it would buy with what it carries, the most useful first. */
function wish(b: Bit, brain: Brain): ItemId | null {
  const { stock } = brain.skill, patch = costOf('patch', 'machine')!, spare = b.tokens - stock * patch * 0.5;
  const kind = needs(b), short = kind !== null && b.ammo[kind] < AMMO[kind].pack && b.tokens >= costOf('ammo', 'machine', 0, kind)!, best = foundOf(b) ?? b.base;
  /** A better piece, or points for the one it wears once it has lost half of them. */
  const armour = (tokens: number): ItemId | null => (['medium', 'light'] as const).find((id) => !outranks(b.armor, id) && tokens >= costOf(id, 'machine')!) ?? (b.armor && b.armor.points < ARMOR[b.armor.id].points / 2 && tokens >= costOf('charge', 'machine')! ? 'charge' : null);
  // Nothing is as useful as being able to shoot.
  if (short && !isArmed(b, best)) return 'ammo';
  if (stock > 1 && b.patches.length) { const piece = armour(b.tokens); if (piece) return piece; }
  // One of each: first what heals, and then what its weapon asks for.
  const more = b.patches.length < stock && (['patch', ...EXTRAS[WEAPONS[b.weapon.id].kind === 'melee' ? 'melee' : 'other']] as const).find((p) => !b.patches.includes(p) && b.tokens >= costOf(p, 'machine')!); if (more) return more;
  // The best it can pay for. Between two that are as good, some bots like one and some the other.
  const guns = SOLD.filter((w) => WEAPONS[w].tier > mightOf(best) && spare >= costOf(w, 'machine')! * 1.1), top = guns.filter((w) => WEAPONS[w].tier === WEAPONS[guns.at(-1)!].tier); if (top.length) return top[b.id % top.length]!;
  if (short) return 'ammo';
  return armour(spare / 1.6);
}
/** What it would get in the black market, if that is open and it has won enough: what makes it strongest first. The easy ones do not know about it. */
function rarity(sim: Sim, b: Bit, brain: Brain): Ware | null {
  const m = sim.market; if (!m?.open || brain.skill.judgement < 0.5) return null; const won = wonOf(b.life, b.tokens);
  return m.stock.filter((w) => won >= MARKET.price[w] * 1.1 && (w === 'heavy' ? !outranks(b.armor, w) : w === 'meteors' || w === 'helper' ? abilityOut(b) === null : tierOf(b) < WEAPONS[w].tier)).sort((x, y) => MARKET.price[y] - MARKET.price[x])[0] ?? null;
}
/** Whether it goes on risking what it has to get to the next step: the bold ones that have already come far with their weapon. */
const saves = (b: Bit, { skill, temper }: Brain) => { const own = foundOf(b), step = own && nextFor(own); return !!step && step.mk > 3 && skill.judgement >= 0.5 && temper > 0.5 && b.tokens < step.price * 1.2; };
/** Makes its weapon better with what it has won, once there is nothing else that it wants. The easy ones only know about the first step. Returns whether it is on its way. */
function improve(sim: Sim, b: Bit, brain: Brain): boolean {
  const own = foundOf(b), step = own && nextFor(own); if (!step || (step.mk > 2 && (brain.skill.judgement < 0.5 || !b.armor)) || wonOf(b.life, b.tokens) < step.price * 1.15) return false;
  const d = gap(b, SQUARE); if (d > 5200) return false; brain.detour = [SQUARE.x, SQUARE.y + 44];
  if (d < 95) { if (b.weapon !== own) sim.swap(b); if (b.weapon === own) sim.upgrade(b); } return true;
}
function shop(sim: Sim, b: Bit, brain: Brain) {
  const rare = b.boss || brain.shy > 0 || b.order ? null : rarity(sim, b, brain);
  if (rare) { const [x, y] = sim.world.stalls[sim.market!.at]!, d = gap(b, { x, y }); if (d < 2600) { brain.detour = [x, y + 44]; if (d < 95) sim.deal(b, rare); return; } }
  const want = wish(b, brain), { boss } = b; if (!want && !boss && brain.shy <= 0 && !b.order && improve(sim, b, brain)) return; if (!want || brain.shy > 0 || b.order) return;
  // An ally does not leave its boss alone for a purchase: far enough, it would count as running away.
  if (boss && boss.calm < 4) return;
  let best = want in PATCHES ? 1500 : 2600;
  for (const m of sim.world.machines) if (!(boss && gap(boss, m) > 400)) { const d = gap(b, m); if (d < best) { best = d; brain.detour = [m.x, m.y + 44]; } }
  // Far from all of them, it orders what it can, if that does not leave it with nothing.
  const cost = best > 1100 && b.calm > 4 && !b.upload && brain.skill.judgement > 0.5 && (PORTABLE as readonly ItemId[]).includes(want) ? costFor(sim, b, want, 'portable', needs(b)) : null;
  if (cost !== null && b.tokens >= cost * 1.5) { if (want === 'ammo' && classFor(b) !== needs(b)) sim.swap(b); if (sim.order(b, want)) { brain.detour = null; return; } }
  if (!brain.detour || best >= 95) return;
  // The machine sells bullets for the weapon in its hands.
  if (want === 'ammo' && classFor(b) !== needs(b)) sim.swap(b);
  sim.buy(b, want);
}

/* ---------- Doing it ---------- */
function act(sim: Sim, b: Bit, brain: Brain, dt: number) {
  const { rng } = sim, { skill } = brain, t = brain.target && !brain.target.gone && !hidden(brain.target) ? brain.target : null;
  const turn = (to: number, k: number) => { b.a += angleTo(b.a, to) * Math.min(1, k * dt); return Math.abs(angleTo(b.a, to)); };
  const aside = sidestep(sim, b, brain); let dir: number, speed = skill.pace;
  b.firing = false;
  // It turns to where the ability has to go, and only then uses it.
  const { trick } = brain;
  if (trick) { if (turn(trick.a, 22) < 0.12) { sim.ability(b, trick.slot); brain.trick = null; } else if ((trick.left -= dt) <= 0) brain.trick = null; }
  // The hand is never still, and it corrects itself little by little. With a line to look at, it is steadier.
  const hand = skill.aim * ((WEAPONS[b.weapon.id] as Weapon).sight ? 0.4 : 1);
  brain.slip += -brain.slip * dt * 3 + hand * Math.sqrt(6 * dt) * (rng.next() + rng.next() + rng.next() - 1.5) * 2;
  if (t) {
    const k = Math.min(1, dt / skill.react), w = inHands(b), melee = w.kind === 'melee', d = gap(b, t), at = facing(b, t), blade = t.kind === 'bit' && WEAPONS[t.weapon.id].kind === 'melee';
    brain.seenX = brain.watched ? lerp(brain.seenX, t.vx, k) : 0; brain.seenY = brain.watched ? lerp(brain.seenY, t.vy, k) : 0; brain.watched += dt;
    const flight = w.speed ? (d / w.speed) * skill.lead : 0, aim = Math.atan2(t.y + brain.seenY * flight - b.y, t.x + brain.seenX * flight - b.x) + brain.slip;
    if (!trick) {
      const off = turn(aim, 6 + 8 * skill.lead), within = melee ? d < w.range + t.r * 0.8 : d - (t.r > 60 ? t.r : 0) < w.range * 0.95;
      // Whoever runs into smoke does not give itself away.
      const keep = b.cloak > 0 ? melee && within : !brain.fleeing || (b.shield <= 0 && !b.fogged);
      b.firing = keep && within && !(t.kind === 'bit' && holdsBack(sim, b, t)) && !inTheWay(sim, b, t) && brain.watched > skill.react && !(t.kind === 'bit' && t.shield > 0.1) && off < (melee ? 0.6 : w.sight ? 18 / Math.max(60, d) : 0.1 + 14 / Math.max(60, d)) && (melee || sim.world.sees(b, t));
    }
    if (brain.fleeing) { dir = brain.exit; speed = 1; }
    else {
      if ((brain.swerve -= dt) <= 0) { brain.swerve = t.kind === 'bit' && !blade ? rng.range(0.2, 0.6) : rng.range(0.35, 1.3); if (rng.chance(0.6)) brain.side = brain.side === 1 ? -1 : 1; }
      const want = distanceTo(b, t, w), off = clamp((d - want) / (melee ? 25 : 70), -1, 1), across = melee ? (d > 160 ? (t.kind === 'bug' ? 0.35 : WEAPONS[t.weapon.id].kind === 'bullet' ? 0.8 : 0.1) : 0.5) : 1 - Math.abs(off) * 0.55;
      dir = Math.atan2(Math.sin(at) * off + Math.sin(at + (Math.PI / 2) * brain.side) * across, Math.cos(at) * off + Math.cos(at + (Math.PI / 2) * brain.side) * across);
      speed = Math.max(speed, 0.85);
    }
  } else {
    let [x, y] = brain.detour ?? [brain.goalX, brain.goalY];
    if (b.boss && !brain.detour) {
      x = b.boss.x + Math.cos(b.id * 1.9) * 95; y = b.boss.y + Math.sin(b.id * 1.9) * 95;
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 34 && aside === null) { b.mx = b.my = 0; if (!trick) turn(b.boss.a, 3); return; }
      speed = d > 260 ? 1 : 0.9;
    }
    dir = Math.atan2(y - b.y, x - b.x); if (!trick) turn(dir, 5);
  }
  if (aside !== null) { dir = aside; speed = 1; if (!brain.trick && !b.ride && b.dash <= 0 && rng.chance(skill.craft * dt * 20)) { const slot = slotOf(b, 'dash'); if (slot !== null) brain.trick = { slot, a: dir, left: 0.5 }; } }
  // Stuck against something: go round it by the other side.
  if ((brain.markFor -= dt) <= 0) { if (gap(b, { x: brain.markX, y: brain.markY }) < 30 && (!t || gap(b, t) > 200)) { brain.side = brain.side === 1 ? -1 : 1; if (brain.detour) { brain.detour = null; brain.shy = 10; } roam(sim, b, brain); } brain.markX = b.x; brain.markY = b.y; brain.markFor = 1; }
  dir = steer(sim, b, inwards(sim, b, dir), brain.side);
  b.mx = Math.cos(dir) * speed; b.my = Math.sin(dir) * speed;
}

function distanceTo(b: Bit, t: Foe, w: Weapon): number {
  // Reloading is the moment to be further away.
  if (b.reload > 0 && t.kind === 'bit') return Math.max(w.range * 0.7, 200);
  if (w.sight && t.kind === 'bit') return w.range * 0.75;
  if (t.kind === 'bit') return Math.min(bestDistance(b.weapon, t.weapon) * (w.kind !== 'melee' && WEAPONS[t.weapon.id].kind !== 'melee' ? 1.2 : 1), w.range * 0.6 + (w.kind === 'melee' ? 40 : 0));
  // From the big ones, out of their blow.
  if (t.kind === 'bug' && t.gun && w.kind !== 'melee') return Math.max(Math.min(bestDistance(b.weapon, t.gun.weapon), w.range * 0.6), BUGS[t.type].radius > 30 ? Math.min(blowReach(t) + 45, w.range * 0.7 + t.r) : 0);
  // Out of the blow around it, if the weapon reaches.
  if (t.type === 'monolith' && w.kind !== 'melee') return Math.min(MEGA.slam.radius + 80, w.range * 0.75 + t.r);
  return w.kind === 'melee' ? w.range * 0.6 + t.r * 0.8 : t.r > 40 ? 215 : 160;
}

/** The way out of what is about to hit it, if it has noticed. */
function sidestep(sim: Sim, b: Bit, brain: Brain): number | null {
  const { react } = brain.skill;
  // Everybody understands a red circle on the ground.
  for (const m of sim.meteors) if (m.wait <= 0 && !m.off && m.by !== b && !m.friends.includes(b) && METEOR_SECONDS - m.left > react * 0.6 && gap(m, b) < m.r + 14) return facing(m, b);
  for (const q of sim.lobs) if (q.warning - q.left > react * (brain.alert ? 0.6 : 1.3) && gap(q, b) < q.r + 16) return facing(q, b);
  const out = outOfBlow(sim, b, react * (brain.alert ? 0.6 : 1.3), brain.side); if (out !== null) return out;
  if (!brain.alert) return null;
  // Across the way of whatever is about to run over it.
  const goose = brain.target?.kind === 'bug' ? brain.target : null; if (goose && (BUGS[goose.type] as BugSpec).charges && (goose.line > 0 || goose.rush > 0) && gap(goose, b) < 620) return facing(goose, b) + (Math.PI / 2) * brain.side;
  for (const f of sim.frosts) if (f.by !== b && !f.friends.includes(b) && !sim.sameTeam(f.by, b) && FROST_SECONDS - f.left > react * 0.6 && gap(f, b) < PATCHES.frost.radius + 10) return facing(f, b);
  if (brain.target?.kind === 'bug' || brain.foe?.kind === 'bug') for (const m of sim.striking) {
    if (m.gone || m.windup <= 0 || sim.friendly(m, b) || Math.abs(m.x - b.x) > 200) continue;
    const slam = m.type === 'firewall', { blow }: BugSpec = BUGS[m.type], reach = slam ? SLAM_RADIUS + 25 : blow ? blowReach(m) + 25 : m.r + b.r + BITE_REACH + 8;
    if ((slam ? SLAM_WARNING : blow ? blow.warning : BITE_WARNING) - m.windup > react * 0.6 && gap(m, b) < reach) return facing(m, b);
  }
  // Across the line, and always to the same side: whoever comes back walks into it.
  const big = brain.target?.kind === 'bug' && brain.target.r > 30 && (brain.target.line > 0 || brain.target.burst > 0) ? brain.target : null, off = big ? angleTo(big.a, facing(big, b)) : 9;
  if (big && Math.abs(off) < 0.45 && gap(big, b) < 480) return facing(big, b) + (Math.PI / 2) * (Math.abs(off) > 0.06 ? Math.sign(off) : brain.side);
  if (!brain.target || (brain.target.kind === 'bug' && !brain.target.gun)) return null;
  let soon = 0.45, way: number | null = null;
  for (const q of sim.bullets) {
    const dx = b.x - q.x, dy = b.y - q.y; if (q.by === b || dx > 400 || dx < -400 || dy > 400 || dy < -400 || (q.by.kind === 'bit' && sim.sameTeam(q.by, b))) continue;
    const v = Math.hypot(q.vx, q.vy), ux = q.vx / v, uy = q.vy / v, along = dx * ux + dy * uy, off = dy * ux - dx * uy;
    if (along < 0 || Math.abs(off) > b.r + 10 || along / v > soon || q.age < react * 0.6) continue;
    soon = along / v; way = Math.atan2(uy, ux) + (off >= 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  return way;
}

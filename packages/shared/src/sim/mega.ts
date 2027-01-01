/**
 * The Monolith: the big bug that takes several bits. It is announced, falls from the sky, stays for a while and leaves. It mends all the time, so alone nobody gets anywhere, and everybody who helps to
 * bring it down has loot of their own: around it, meeting others is a reason to get on. What bots make of it is at the end.
 */
import { ABILITIES, ABILITY_IDS, AMMO, BOT_RAID, BUGS, MAX_HP, MEGA, TRAIT_ODDS, type AbilityId } from '../content.ts';
import { ammoOf } from '../gun.ts';
import { TAU, angleTo, clamp } from '../math.ts';
import { METEOR_SECONDS } from '../protocol.ts';
import { withTrait } from '../traits.ts';
import { RING_TILES, TILE_H, TILE_W, ringAt, zoneAt } from '../world.ts';
import { fullArmor } from './armor.ts';
import { newBug } from './bugs.ts';
import { lent } from './given.ts';
import { isFirstBug, isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Attack, Bit, Blow, Brain, Bug, Loot, Mega } from './types.ts';
import { bulletsOf, tierOf } from './weapons.ts';

type Point = { x: number; y: number };
const SPEC = BUGS.monolith, LEGENDS = ABILITY_IDS.filter((id) => ABILITIES[id].rarity === 'legendary') as AbilityId[];
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Seconds in which it remembers who has hurt it. */
const GRUDGE = 6;

export const newMega = (): Mega => ({ state: 'away', x: 0, y: 0, left: MEGA.first, next: 0, bug: null, help: new Map(), blows: [], attack: null, last: 'rain', rest: 0, busy: 0, waves: 0, wave: 0, crumbs: 0 });

/* ---------- Where and when ---------- */
/** Open ground inland or in the middle, never next to a village, where The Firewall lives or so close to the coast that what it throws would reach it. */
function isOpen(sim: Sim, x: number, y: number): boolean {
  const { room, village } = MEGA.place, w = sim.world, zone = zoneAt(x, y); if (zone !== 'autumn' && zone !== 'forest' && zone !== 'ruins') return false;
  if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => ringAt(x + i! * SPEC.sight, y + j! * SPEC.sight) === 'coast')) return false;
  return w.machines.every((q) => gap(q, { x, y }) > village) && w.free(x, y, room) && !w.inPond(x, y, 1.5);
}
/** One such place, far from the last one and with nobody around if there is any. About one try in thirty finds it. */
function place(sim: Sim, last: Point): Point {
  const { apart, alone } = MEGA.place, { rng } = sim, tiles = [...RING_TILES.inland, ...RING_TILES.middle];
  for (let i = 0; ; i++) {
    const [a, b] = rng.pick(tiles), x = (a + rng.next()) * TILE_W, y = (b + rng.next()) * TILE_H;
    if (isOpen(sim, x, y) && (i > 4000 || gap(last, { x, y }) > apart) && (i > 2000 || !sim.bitsNear(x, y, alone).length)) return { x, y };
  }
}
function announce(sim: Sim, m: Mega) {
  Object.assign(m, place(sim, m), { state: 'coming', left: MEGA.notice, next: sim.rng.range(MEGA.every[0], MEGA.every[1]) });
  for (const b of sim.bits) if (b.brain) b.brain.raid = goes(sim, b, b.brain, m); else sim.events.notice(b, 'mega_coming', { n: MEGA.notice });
}
function land(sim: Sim, m: Mega) {
  m.bug = newBug(sim, 'monolith', m.x, m.y); sim.bugs.push(m.bug); m.bug.a = Math.PI / 2;
  Object.assign(m, { state: 'here', left: MEGA.stays, help: new Map(), attack: null, last: 'slam', rest: MEGA.rest[0], crumbs: 0 }); boom(sim, m, 60);
  // Those who have found a weapon meanwhile think about it again.
  for (const b of sim.bits) if (b.brain && !b.brain.raid) b.brain.raid = goes(sim, b, b.brain, m);
}
/** The end of it, one way or the other. */
function gone(sim: Sim, m: Mega, state: 'away' | 'fallen', left: number) { m.bug!.gone = true; sim.bugs = sim.bugs.filter((b) => b !== m.bug); Object.assign(m, { state, left, bug: null, blows: [], attack: null }); }
function boom(sim: Sim, { x, y }: Point, r: number) {
  const { radius } = MEGA.slam; sim.ring(x, y, radius, '#ffffff', true);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; sim.emit(x, y, { k: 'boom', x: x + Math.cos(a) * radius * 0.55, y: y + Math.sin(a) * radius * 0.55, r, c: '#d8c9a8' }); }
}

export function stepMega(sim: Sim, m: Mega, dt: number) {
  m.next -= dt; m.left -= dt;
  if (m.blows.length) stepBlows(sim, m, dt);
  if (m.state === 'here') {
    if (m.left > 0) { fight(sim, m, m.bug!, dt); return; }
    for (const [b] of m.help) sim.events.notice(b, 'mega_left');
    sim.emit(m.x, m.y, { k: 'fall', x: m.bug!.x, y: m.bug!.y, r: 0 }); gone(sim, m, 'away', m.next); return;
  }
  if (m.state === 'coming' && m.left <= MEGA.landing && !m.blows.length && m.left > 0) {
    const { x, y } = m, { radius, damage, push } = MEGA.slam; sim.emit(x, y, { k: 'fall', x, y, r: radius }); m.blows.push({ x, y, x2: x, y2: y, r: radius, left: m.left, warning: MEGA.landing, damage, push });
  }
  if (m.left > 0) return;
  if (m.state === 'away') announce(sim, m); else if (m.state === 'coming') land(sim, m);
  else Object.assign(m, { state: 'away', left: m.next, help: new Map() });
}

/* ---------- The fight ---------- */
/** Those it can see and has a reason to hit. */
const rivals = (sim: Sim, m: Mega, bug: Bug) => sim.bitsNear(bug.x, bug.y, MEGA.reach).filter((b) => !isHidden(b) && (gap(b, bug) < SPEC.sight || sim.time - (m.help.get(b)?.at ?? -9) < GRUDGE));
/** From its first blow to its last one, from 0 to 1. */
const worn = (bug: Bug) => 1 - clamp(bug.hp / SPEC.hp, 0, 1);

function fight(sim: Sim, m: Mega, bug: Bug, dt: number) {
  bug.hp = Math.min(SPEC.hp, bug.hp + MEGA.mends * dt); bug.frost -= dt; bug.windup = Math.max(0, m.busy); bug.kx = bug.ky = 0; bug.pull = null;
  // Nobody stands inside it.
  for (const b of sim.bitsNear(bug.x, bug.y, bug.r)) { const a = Math.atan2(b.y - bug.y, b.x - bug.x); b.kx = Math.cos(a) * 330; b.ky = Math.sin(a) * 330; }
  if (m.waves > 0 && (m.wave -= dt) <= 0) { m.waves--; m.wave = MEGA.rain.gap; drop(sim, m, bug); }
  if (m.busy > 0) { m.busy -= dt; if (m.busy <= 0) { m.attack = null; m.rest = MEGA.rest[0] + (MEGA.rest[1] - MEGA.rest[0]) * worn(bug); } return; }
  const seen = rivals(sim, m, bug), near = seen.reduce<Bit | null>((a, b) => (!a || gap(b, bug) < gap(a, bug) ? b : a), null); bug.target = near;
  if (near) step(sim, bug, near, dt); else { bug.vx = bug.vy = 0; }
  if ((m.rest -= dt) <= 0 && near) attack(sim, m, bug, seen);
}
/** It turns towards the closest one and drags itself a little after it, never far from where it fell. */
function step(sim: Sim, bug: Bug, to: Bit, dt: number) {
  const a = Math.atan2(to.y - bug.y, to.x - bug.x), pace = SPEED(bug); bug.a += angleTo(bug.a, a) * Math.min(1, dt * 3);
  const x = bug.x + Math.cos(a) * pace * dt, y = bug.y + Math.sin(a) * pace * dt, ok = gap(to, bug) > bug.r + 90 && Math.hypot(x - bug.homeX, y - bug.homeY) < SPEC.leash && sim.world.free(x, y, bug.r);
  bug.vx = ok ? Math.cos(a) * pace : 0; bug.vy = ok ? Math.sin(a) * pace : 0; if (ok) { bug.x = x; bug.y = y; }
}
const SPEED = (bug: Bug) => (bug.frost > 0 ? SPEC.speed / 2 : SPEC.speed);

/** One after another, always in the same order so that it can be learned. The blow around it waits for somebody to be there. */
const NEXT: Record<Attack, Attack> = { slam: 'lane', lane: 'rain', rain: 'slam' };
function attack(sim: Sim, m: Mega, bug: Bug, seen: Bit[]) {
  const { slam, lane, rain } = MEGA; let kind = NEXT[m.last]; if (kind === 'slam' && !seen.some((b) => gap(b, bug) < slam.radius + 40)) kind = 'lane';
  m.attack = m.last = kind;
  if (kind === 'slam') { m.busy = slam.warning; blow(sim, m, bug, bug, slam.radius, slam); }
  if (kind === 'lane') {
    m.busy = lane.warning; const far = [...seen].sort((a, b) => gap(b, bug) - gap(a, bug)).slice(0, lane.most); bug.a = Math.atan2(far[0]!.y - bug.y, far[0]!.x - bug.x);
    for (const b of far) { const a = Math.atan2(b.y - bug.y, b.x - bug.x), len = sim.world.cast(bug.x, bug.y, a, lane.length); blow(sim, m, bug, { x: bug.x + Math.cos(a) * len, y: bug.y + Math.sin(a) * len }, lane.width, lane); }
  }
  if (kind === 'rain') { m.waves = rain.waves; m.wave = 0; m.busy = (rain.waves - 1) * rain.gap + METEOR_SECONDS; }
}
function drop(sim: Sim, m: Mega, bug: Bug) { const { rain } = MEGA; for (const b of rivals(sim, m, bug).slice(0, rain.most)) blow(sim, m, b, b, rain.radius, { ...rain, warning: METEOR_SECONDS }); }
function blow(sim: Sim, m: Mega, from: Point, to: Point, r: number, { warning, damage, push }: { warning: number; damage: number; push: number }) {
  const { x, y } = from, { x: x2, y: y2 } = to; m.blows.push({ x, y, x2, y2, r, left: warning, warning, damage, push });
  sim.emit(x, y, m.attack === 'rain' ? { k: 'meteor', x, y, r } : m.attack === 'lane' ? { k: 'lane', x, y, x2, y2, r } : { k: 'warn', x, y, r, c: '#ff6a5a', left: warning });
}

/** The closest place to somebody of the line that a blow hits. */
function nearest(q: Blow, p: Point): Point {
  const dx = q.x2 - q.x, dy = q.y2 - q.y, long = dx * dx + dy * dy, k = long ? clamp(((p.x - q.x) * dx + (p.y - q.y) * dy) / long, 0, 1) : 0; return { x: q.x + dx * k, y: q.y + dy * k };
}
function stepBlows(sim: Sim, m: Mega, dt: number) {
  const due = m.blows.filter((q) => (q.left -= dt) <= 0); if (!due.length) return;
  m.blows = m.blows.filter((q) => q.left > 0);
  // What falls from the sky before it does is already it.
  const by = m.bug ?? newBug(sim, 'monolith', m.x, m.y);
  for (const q of due) {
    const round = q.x === q.x2 && q.y === q.y2; if (round && q.r === MEGA.slam.radius && m.bug) sim.ring(q.x, q.y, q.r, '#ffffff', true);
    for (const b of sim.bits) {
      if (b.gone) continue; const at = nearest(q, b), d = gap(at, b); if (d >= q.r) continue;
      const a = d > 1 ? Math.atan2(b.y - at.y, b.x - at.x) : b.a; if (sim.hurt(b, q.damage, by)) { b.kx += Math.cos(a) * q.push; b.ky += Math.sin(a) * q.push; }
    }
  }
}

/* ---------- Who helped, and what they get ---------- */
/** Somebody has taken so much from it. Their helper and their meteors count as theirs. Being hit or healing others does not count. */
export function helped(sim: Sim, by: Bit | null, damage: number) {
  const m = sim.mega!, bug = m.bug!; if (by) { const h = m.help.get(by) ?? { damage: 0, at: 0 }; h.damage += damage; h.at = sim.time; m.help.set(by, h); }
  // Pieces of it jump towards those who are at it, with bullets inside. Otherwise people would run out before it does.
  while (m.crumbs < MEGA.loot.crumbs - 1 && worn(bug) + damage / SPEC.hp >= (m.crumbs + 1) / MEGA.loot.crumbs) {
    m.crumbs++; sim.emit(bug.x, bug.y, { k: 'boom', x: bug.x, y: bug.y, r: 60, c: '#d8c9a8' });
    for (const [b, h] of m.help) if (!b.gone && sim.time - h.at < GRUDGE) { const a = Math.atan2(b.y - bug.y, b.x - bug.x), d = Math.max(bug.r + 20, gap(b, bug) - 50); keep(sim.drop(bug.x, bug.y, { kind: 'ammo', ...bulletsOf(sim.rng, b) }, 0, bug.x + Math.cos(a) * d, bug.y + Math.sin(a) * d), b); }
  }
}
/** Tokens for each of those who have done their part, if it fell now. Whoever is deleted keeps what they did, so nobody gains by deleting somebody else. */
export function sharesOf({ help }: Mega): Map<Bit, number> {
  const { least, even } = MEGA.loot, fair = [...help].filter(([, h]) => h.damage >= least * SPEC.hp), all = fair.reduce((n, [, h]) => n + h.damage, 0);
  return new Map(fair.map(([b, h]) => [b, Math.floor(SPEC.tokens * (even / fair.length + ((1 - even) * h.damage) / all))]));
}
/** For a single bit, who has earned it. */
const keep = (l: Loot, b: Bit) => { l.only = b; l.whose = b.id; };
/** It has fallen: a pile for each one, and three prizes among all of them. */
export function payOut(sim: Sim, m: Mega, bug: Bug) {
  const { rng } = sim, shares = sharesOf(m), lucky = [...shares.keys()], n = shares.size, at = { x: bug.x, y: bug.y }; m.x = at.x; m.y = at.y;
  boom(sim, at, 110); gone(sim, m, 'fallen', MEGA.loot.seconds);
  const spot = (far = rng.range(40, 170)): [number, number] => { const a = rng.range(0, TAU), x = at.x + Math.cos(a) * far, y = at.y + Math.sin(a) * far; return sim.world.free(x, y, 16) ? [x, y] : [at.x, at.y]; };
  for (const [b, tokens] of shares) {
    const piles = 10; sim.events.flow('bug', tokens, b.bot);
    for (let i = 0; i < piles; i++) keep(sim.drop(at.x, at.y, { kind: 'token', value: Math.floor(tokens / piles) + (i < tokens % piles ? 1 : 0), bot: b.bot }, 0, ...spot()), b);
    // Everybody finds out what a Patch is with their first bug, also when it is this one.
    if (!b.gone && isFirstBug(b)) keep(sim.drop(at.x, at.y, { kind: 'patch', patch: 'patch', given: !b.bot }, 0, ...spot()), b);
    if (!b.gone) {
      b.life.bugs.monolith = (b.life.bugs.monolith ?? 0) + 1;
      // It counts towards the weapon that bugs lend, like any other.
      const id = lent(rng, b), ammo = id && ammoOf(id), value = ammo ? AMMO[ammo].pack : 0; if (id) keep(sim.drop(at.x, at.y, { kind: 'weapon', weapon: { id, skin: 'stock', given: true } }, 0, ...spot(110)), b); if (ammo) keep(sim.drop(at.x, at.y, { kind: 'ammo', ammo, value, given: value }, 0, ...spot()), b);
    }
    sim.events.notice(b, 'mega_share', { n, tokens });
  }
  for (const [b] of m.help) if (!shares.has(b)) sim.events.notice(b, 'mega_little');
  if (!n) return;
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [lucky[i], lucky[j]] = [lucky[j]!, lucky[i]!]; }
  // They do not grow with how many helped. With three or more, nobody gets two.
  const worn = fullArmor('heavy'), prizes = [{ kind: 'weapon' as const, weapon: withTrait(sim.chance, { id: rng.pick(MEGA.loot.weapons), skin: sim.botSkin() }, TRAIT_ODDS.monolith) }, { kind: 'armor' as const, armor: worn.id, points: worn.points }, { kind: 'ability' as const, ability: rng.pick(LEGENDS) }];
  prizes.forEach((what, i) => { const [x, y] = spot(90); keep(sim.drop(x, y, what), lucky[i % n]!); });
}
/** Whoever leaves the match takes nothing: the rest share it among them. */
export function leaveShare(sim: Sim, b: Bit) {
  if (!sim.mega) return; sim.mega.help.delete(b);
  sim.loot = sim.loot.filter((l) => { if (l.only !== b) return true; if (l.kind === 'token') sim.events.flow('vanished', l.value, l.bot ?? true); return false; });
}

/* ---------- For bots ---------- */
/** Whether it wants to go. It takes something better than what one starts with, or a lot of nerve. */
function goes({ rng }: Sim, b: Bit, brain: Brain, m: Mega): boolean {
  const likes = rng.next(), strong = tierOf(b) > 0; return !b.gone && !b.boss && gap(b, m) < BOT_RAID.far && likes < (strong ? BOT_RAID.keen : BOT_RAID.poor) * (0.6 + 0.8 * brain.temper);
}
/** Next to it, bots leave the others alone, unless they are of the kind that never does. */
export function shareRaid({ mega: m }: Sim, b: Bit, o: Bit): boolean {
  return !!m && (m.state === 'here' || m.state === 'coming') && b.brain!.temper < BOT_RAID.loyal && gap(b, m) < BOT_RAID.peace && gap(o, m) < BOT_RAID.peace;
}
/** Among so many bullets some go astray: a bot next to it takes one for that, up to a point. */
export const forgives = (sim: Sim, b: Bit, by: Bit | Bug) => by.kind === 'bit' && !!b.brain && b.hp > BOT_RAID.forgives.over && b.brain.foe !== by && shareRaid(sim, b, by) && sim.rng.chance(BOT_RAID.forgives.odds);
/** Whoever is on it does not look for anything else to fight, unless it is attacked. */
export const isRaiding = ({ mega: m }: Sim, { raid, temper }: Brain) => raid && temper < BOT_RAID.loyal && (m?.state === 'coming' || m?.state === 'here');
/** It, for whoever has gone there and has the health for it. */
export function raidTarget({ mega: m }: Sim, b: Bit, brain: Brain): Bug | null {
  return m?.bug && brain.raid && gap(b, m.bug) < 800 && b.hp >= (brain.target === m.bug ? 45 : 75) ? m.bug : null;
}
/** Where to walk because of it: to it, away from it to recover, or to one's own loot. Null if it has nothing to do with this bot. */
export function raidWay(sim: Sim, b: Bit, brain: Brain): [number, number] | null {
  const m = sim.mega; if (!m || m.state === 'away') return null;
  const d = gap(b, m), a = Math.atan2(b.y - m.y, b.x - m.x), at = (far: number, turn = 0): [number, number] => [m.x + Math.cos(a + turn) * far, m.y + Math.sin(a + turn) * far];
  if (m.state === 'fallen') { const l = sim.loot.find((o) => o.only === b); return l ? [l.x, l.y] : null; }
  const { radius } = MEGA.slam;
  if (!brain.raid) return m.state === 'here' && d < SPEC.sight + 150 ? at(SPEC.sight + 400) : null;
  if (m.state === 'coming') return at(radius + 230, d < radius + 330 ? 0.5 * brain.side : 0);
  return b.hp < Math.min(MAX_HP, 75) ? at(MEGA.reach + 100, 0.2 * brain.side) : [m.bug!.x, m.bug!.y];
}
/** The way out of what is about to fall on it. Everybody understands a red mark on the ground, but it takes them `wait` seconds to notice. */
export function outOfBlow({ mega: m }: Sim, b: Bit, wait: number, side: number): number | null {
  if (!m?.blows.length || Math.abs(b.x - m.x) > MEGA.reach + 200) return null;
  let soon = Infinity, way: number | null = null;
  for (const q of m.blows) {
    if (q.left >= soon || q.warning - q.left < wait) continue; const at = nearest(q, b), d = gap(at, b); if (d > q.r + 16) continue;
    soon = q.left; way = d > 4 ? Math.atan2(b.y - at.y, b.x - at.x) : q.x === q.x2 && q.y === q.y2 ? b.a + (Math.PI / 2) * side : Math.atan2(q.y2 - q.y, q.x2 - q.x) + (Math.PI / 2) * side;
  }
  return way;
}

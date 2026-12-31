import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, AMMO_IDS, BUGS, FIRST_WEAPON, Lens, MAX_HP, MEGA, SnapshotReader, SnapshotWriter, Sim, noSupplies, ringAt, sharesOf, zoneAt, type Bit, type BotLevel, type FxEvent, type Mega, type NoticeCode, type SimEvents, type SpawnOptions, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, HP = BUGS.monolith.hp, gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
/** The Monolith has just landed, and there is nothing else on the island. */
function landed(seed = 1, events: Partial<SimEvents> = {}): { sim: Sim; m: Mega; join: (name: string, away?: number, turn?: number, o?: Partial<SpawnOptions>) => Bit } {
  const sim = new Sim({ seed, events }), m = sim.mega!; sim.bugs = []; sim.boxes = []; m.left = 0; sim.step(DT); m.left = DT / 2; sim.step(DT); assert.equal(m.state, 'here');
  return { sim, m, join: (name, away = 400, turn = 0, o = {}) => Object.assign(sim.spawn({ name, ...o }), { x: m.x + Math.cos(turn) * away, y: m.y + Math.sin(turn) * away, shield: 0 }) };
}
const hit = (sim: Sim, b: Bit, part: number) => sim.hurt(sim.mega!.bug!, HP * part, b), theirs = (sim: Sim, b: Bit) => sim.loot.filter((l) => l.only === b), tokens = (sim: Sim, b: Bit) => theirs(sim, b).reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0);
const prizes = (sim: Sim, b: Bit) => theirs(sim, b).filter((l) => l.kind === 'weapon' || l.kind === 'armor' || l.kind === 'ability');

test('everybody who did a fair part has a share: half is the same for all and half goes by what each one did', () => {
  const said: [string, NoticeCode][] = [], { sim, m, join } = landed(1, { notice: (b, code) => { said.push([b.name, code]); } }), [a, b, c, far] = ['a', 'b', 'c', 'far'].map((n, i) => join(n, 400, i)) as [Bit, Bit, Bit, Bit];
  hit(sim, a, 0.5); hit(sim, b, 0.3); hit(sim, far, 0.01); hit(sim, c, 0.15); hit(sim, c, 1); assert.equal(m.state, 'fallen'); assert.ok(!sim.bugs.length);
  const pot = BUGS.monolith.tokens, all = [a, b, c].map((o) => tokens(sim, o)); assert.ok(all[0]! > all[1]! && all[1]! > all[2]! && all[2]! >= (pot * MEGA.loot.even) / 3, `${all}`); const sum = all.reduce((n, v) => n + v, 0); assert.ok(sum <= pot && sum > pot - 5, `${sum}`);
  assert.equal(tokens(sim, far) + prizes(sim, far).length, 0, 'one shot from afar is not helping'); assert.ok(said.some(([n, k]) => n === 'far' && k === 'mega_little') && said.filter(([, k]) => k === 'mega_share').length === 3);
  assert.deepEqual([a, b, c, far].map((o) => o.life.bugs.monolith), [1, 1, 1, undefined], 'it counts for all of them');
  assert.ok(sim.loot.every((l) => l.only), 'nothing is for whoever comes first'); assert.deepEqual([a, b, c].map((o) => prizes(sim, o).length), [1, 1, 1]);
});

test('what it gives does not grow with how many come', () => {
  for (const n of [1, 2, 5, 12]) {
    const { sim, join } = landed(n), all = Array.from({ length: n }, (_, i) => join(`b${i}`, 400, i)); for (const b of all) hit(sim, b, 0.8 / n); hit(sim, all[0]!, 1);
    const given = all.reduce((s, b) => s + tokens(sim, b), 0); assert.ok(given <= BUGS.monolith.tokens && given > BUGS.monolith.tokens - n - 1, `${n}: ${given}`); assert.equal(all.reduce((s, b) => s + prizes(sim, b).length, 0), 3);
    assert.ok(Math.max(...all.map((b) => prizes(sim, b).length)) === Math.ceil(3 / n));
  }
});

test('whoever is deleted meanwhile keeps their share, and whoever leaves the match does not', () => {
  const { sim, m, join } = landed(4), [a, dead, left] = ['a', 'dead', 'left'].map((n, i) => join(n, 400, i)) as [Bit, Bit, Bit]; for (const b of [a, dead, left]) hit(sim, b, 0.3);
  sim.hurt(dead, 999, a); assert.ok(dead.gone); const before = sharesOf(m).get(a)!; assert.equal(sharesOf(m).size, 3, 'deleting somebody is no way to get more');
  sim.forfeit(left); sim.remove(left); assert.equal(sharesOf(m).size, 2); assert.ok(sharesOf(m).get(a)! > before, 'the others share what was for them');
  hit(sim, a, 1); assert.ok(tokens(sim, dead) > BUGS.monolith.tokens * 0.25); assert.equal(theirs(sim, left).length, 0);
  // It comes back to the island, and its part still waits.
  sim.place(dead, 0); Object.assign(dead, { x: m.x, y: m.y, abilities: ['dash', 'blink'] }); const mine = tokens(sim, dead); run(sim, 6, () => { const l = theirs(sim, dead).find((o) => o.kind === 'token'); if (l) Object.assign(dead, { x: l.x, y: l.y }); }); assert.ok(Math.abs(dead.tokens - mine) < 1, `${dead.tokens} of ${mine}`);
  const waits = theirs(sim, a).length; assert.ok(waits > 0); sim.remove(a); assert.equal(theirs(sim, a).length, 0, 'nor does what was already on the ground');
});

test('only its owner can see and take it, and it waits longer than the rest', () => {
  const { sim, m, join } = landed(5), a = join('a'), b = join('b', 400, 2); hit(sim, a, 1); assert.ok(prizes(sim, a).length === 3); sim.loot = sim.loot.filter((l) => l.kind !== 'ammo'); b.x = m.x; b.y = m.y;
  const seen = (o: Bit) => new Lens(sim).snapshot(o, o, 1, 0, new Set(), true); assert.equal(seen(b).loot.length, 0); assert.equal(seen(a).loot.length, theirs(sim, a).length);
  assert.deepEqual([seen(b).mega, seen(a).mega?.[0], seen(a).mega?.[5]], [undefined, 3, tokens(sim, a)]);
  const n = sim.loot.length; for (const l of [...sim.loot]) { Object.assign(b, { x: l.x, y: l.y }); assert.equal(sim.nearLoot(b), null); sim.step(DT); } run(sim, 45, () => { b.x = m.x; b.y = m.y; }); assert.equal(sim.loot.length, n); assert.equal(b.tokens, 0);
  run(sim, MEGA.loot.seconds - 45); assert.equal(sim.loot.length, 0); assert.equal(m.state, 'away');
});

test('a helper, meteors and a team count for whoever they belong to', () => {
  const { sim, m, join } = landed(6), a = join('a', 130), mate = join('mate', 420, 2), hp = () => m.help.get(a)?.damage ?? 0;
  a.abilities = ['dash', 'helper']; a.quarrel = { with: m.bug!, at: sim.time }; sim.ability(a, 1); run(sim, 3, () => { a.hp = MAX_HP; a.quarrel!.at = sim.time; a.quarrel!.with = m.bug!; }); const bitten = hp(); assert.ok(bitten >= ABILITIES.helper.damage, 'the helper bites it');
  sim.meteors = [{ x: m.bug!.x + 90, y: m.bug!.y, wait: 0, left: DT / 2, r: 62, by: a, friends: [], off: false }]; sim.step(DT); assert.equal(hp(), bitten + ABILITIES.meteors.damage);
  mate.boss = a; hit(sim, a, 0.5); hit(sim, mate, 0.4); hit(sim, a, 1); assert.ok(tokens(sim, a) && tokens(sim, mate), 'each one in a team has their own');
});

test('everybody knows where it is going to fall, and how it is, however far they are', () => {
  let told = 0; const sim = new Sim({ seed: 9, events: { notice: (_b, code) => { if (code === 'mega_coming') told++; } } }), me = sim.spawn({ name: 'me' }), m = sim.mega!, writer = new SnapshotWriter(), reader = new SnapshotReader();
  const look = () => { const s = new Lens(sim).snapshot(me, me, 1, 0, new Set(), true), got = reader.read(writer.write(s)); assert.deepEqual(got.mega, s.mega); return s.mega; }; assert.equal(look(), undefined);
  m.left = 0; sim.step(DT); assert.equal(told, 1); assert.deepEqual(look(), [1, Math.round(m.x), Math.round(m.y), MEGA.notice, 1000, 0]); assert.ok(gap(me, m) > MEGA.place.alone);
  sim.fx = []; let warned = 0; run(sim, MEGA.notice + 0.1, () => { me.hp = MAX_HP; if (!warned && sim.fx.some(({ e }) => e.k === 'fall')) warned = sim.time; }); assert.equal(m.state, 'here'); assert.ok(sim.time - warned > MEGA.landing - 0.2);
  hit(sim, me, 0.5); const row = look()!; assert.deepEqual([row[0], row[5]], [2, BUGS.monolith.tokens]); assert.ok(Math.abs(row[4] - 500) < 5);
});

test('it falls on open ground inland, never in a village nor on somebody, and somewhere else each time', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const sim = new Sim({ seed }), m = sim.mega!; sim.fillWithBots(40, true); let last = { x: -9999, y: -9999 };
    for (let i = 0; i < 4; i++) {
      Object.assign(m, { state: 'away', left: 0, bug: null }); sim.step(DT); assert.equal(m.state, 'coming'); assert.notEqual(ringAt(m.x, m.y), 'coast'); assert.ok(['autumn', 'forest', 'ruins'].includes(zoneAt(m.x, m.y)));
      assert.ok(sim.world.free(m.x, m.y, MEGA.place.room)); assert.ok(gap(m, last) > MEGA.place.apart); assert.ok(sim.bits.every((b) => b.gone || gap(b, m) > MEGA.place.alone - 20)); last = { x: m.x, y: m.y };
    }
  }
});

test('it comes every eight minutes or so, and leaves by itself', () => {
  const sim = new Sim({ seed: 3 }), m = sim.mega!, at: number[] = []; sim.bugs = []; sim.boxes = []; let before = m.state, stayed = 0; run(sim, 1500, () => { if (m.state !== before) { before = m.state; if (before === 'coming') at.push(sim.time); } if (m.state === 'here') stayed += DT; });
  assert.equal(at.length, 3); assert.ok(Math.abs(at[0]! - MEGA.first) < 1); for (const i of [1, 2]) assert.ok(at[i]! - at[i - 1]! >= MEGA.every[0] - 1 && at[i]! - at[i - 1]! <= MEGA.every[1] + 1); assert.ok(Math.abs(stayed - MEGA.stays * 3) < 1); assert.equal(sim.bugs.length, 0);
});

/** How much each attack hurts somebody who does that when it starts, with the seconds until the first blow. */
function suffer(kind: 'slam' | 'lane' | 'rain', away: number, move: (b: Bit, sim: Sim) => void) {
  const { sim, m, join } = landed(11), b = join('b', away, Math.PI / 2); sim.boxes = []; m.last = kind === 'slam' ? 'rain' : kind === 'lane' ? 'slam' : 'lane'; m.rest = 0.01; let from = 0, first = 0; const marks: FxEvent['k'][] = [];
  run(sim, 4, () => { if (m.attack === kind && !from) from = sim.time; if (from) { if (m.attack === kind) move(b, sim); if (b.hp < MAX_HP && !first) first = sim.time - from; } marks.push(...sim.fx.map((f) => f.e.k)); sim.fx = []; m.rest = from ? 9 : m.rest; });
  assert.ok(from, `${kind} never came`); return { lost: MAX_HP - b.hp, first, marks };
}
test('each blow is seen coming: whoever stays is hit, and whoever walks away in time is not', () => {
  const still = (b: Bit) => { b.mx = b.my = 0; }, out = (b: Bit) => { b.my = 1; }, aside = (b: Bit) => { b.mx = 1; };
  for (const [kind, away, flee, warning, mark, damage] of [['slam', 170, out, MEGA.slam.warning, 'warn', MEGA.slam.damage], ['lane', 500, aside, MEGA.lane.warning, 'lane', MEGA.lane.damage], ['rain', 400, aside, 0.9, 'meteor', MEGA.rain.damage * MEGA.rain.waves]] as const) {
    const s = suffer(kind, away, still); assert.ok(s.marks.includes(mark)); assert.ok(Math.abs(s.first - warning) < 0.1, `${kind} after ${s.first}`); assert.ok(s.lost >= damage - 5 && s.lost < MAX_HP, `${kind}: ${s.lost}`); assert.equal(suffer(kind, away, flee).lost, 0, kind);
  }
});

test('nobody is safe further than it reaches, and it does not go far after anybody', () => {
  const { sim, m, join } = landed(12), b = join('b', 830, 1); let hurt = 0; run(sim, 12, () => { m.help.set(b, { damage: 1, at: sim.time }); if (b.hp < MAX_HP) hurt++; b.hp = MAX_HP; Object.assign(b, { x: m.x + Math.cos(1) * 830, y: m.y + Math.sin(1) * 830, kx: 0, ky: 0 }); }); assert.ok(hurt > 1, 'further than a sniper rifle reaches');
  assert.ok(gap(m.bug!, m) <= BUGS.monolith.leash);
  { const { sim, m, join } = landed(12), b = join('b', 830, 1); run(sim, 10); assert.equal(b.hp, MAX_HP, 'who only passes by, it leaves alone'); assert.equal(m.attack, null); }
});

test('hooks, pushes, cold and vehicles do not move it nor stop it', () => {
  const { sim, m, join } = landed(13), bug = m.bug!, b = join('b', 200, 0); b.a = Math.PI; b.abilities = ['hook', 'pulse']; const at = { x: bug.x, y: bug.y }, near = () => gap(bug, at) < 60;
  sim.ability(b, 0); sim.ability(b, 1); bug.frost = 3; let attacks = 0; run(sim, 9, () => { b.hp = MAX_HP; b.shield = 0; if (m.busy > 0 && m.busy <= DT) attacks++; }); assert.ok(near()); assert.ok(attacks >= 2, `${attacks} attacks`); assert.equal(bug.pull, null);
  const v = sim.vehicles[0]!; Object.assign(v, { x: bug.x + 300, y: bug.y, battery: 1 }); Object.assign(b, { x: v.x, y: v.y, hp: MAX_HP }); sim.mount(b, v); b.mx = -1; v.a = Math.PI; run(sim, 1.2, () => { b.hp = MAX_HP; }); assert.equal(b.ride, null, 'it throws off whoever runs into it'); assert.ok(gap(b, bug) > bug.r - 5);
  // Nor does anybody stay inside.
  Object.assign(b, { x: bug.x + 10, y: bug.y, mx: 0, kx: 0 }); run(sim, 0.8, () => { b.hp = MAX_HP; }); assert.ok(gap(b, bug) > bug.r - 5);
});

test('with a blade it can be hit from its edge, and it gives bullets to those who are at it', () => {
  const { sim, m, join } = landed(14), k = join('k', BUGS.monolith.radius + 60, 0, { weapon: { id: 'knife', skin: 'stock' } }); k.a = Math.PI; sim.shoot(k); assert.ok((m.help.get(k)?.damage ?? 0) > 30);
  const g = join('g', 400, 2), idle = join('idle', 300, 4), sum = (b: Bit) => AMMO_IDS.reduce((n, id) => n + b.ammo[id], 0); g.ammo.pistol = 0; const before = sum(idle); hit(sim, g, 0.5); assert.equal(m.crumbs, Math.floor(MEGA.loot.crumbs * 0.5)); run(sim, 1.5, () => { g.hp = MAX_HP; m.rest = 9; }); assert.ok(sum(g) > 20, `${sum(g)}`); assert.equal(sum(idle), before);
});

function raid(seed: number, n: number, level: BotLevel, weapon: WeaponId | null) {
  const { sim, m } = landed(seed), guns: WeaponId[] = ['shotgun', 'rifle', 'smg', 'burst', 'raygun'];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, b = sim.spawn({ name: `b${i}`, bot: level, weapon: { id: weapon ?? guns[(i + seed) % guns.length]!, skin: 'stock' }, ...(weapon ? { armor: { id: 'heavy', points: 75 }, supplies: { ...noSupplies(), patches: ['patch', 'patch', 'encrypt'] } } : {}) }); Object.assign(b, { x: m.x + Math.cos(a) * 520, y: m.y + Math.sin(a) * 520 }); Object.assign(b.brain!, { raid: true, temper: 0.3 }); }
  for (const bits = [...sim.bits]; m.state === 'here'; ) { for (const b of bits) if (b.gone) b.respawn = 99; else b.brain!.raid = true; sim.step(DT); sim.fx.length = 0; } return (m.state as string) === 'fallen';
}
test('it is too much for one, however well armed, and falls to several', () => {
  for (const weapon of ['laser', 'knife', 'rifle'] as const) for (const seed of [1, 2]) assert.equal(raid(seed, 1, 'hard', weapon), false, `${weapon} alone`);
  let won = 0; for (let seed = 1; seed <= 5; seed++) won += +raid(seed, 6, 'normal', null); assert.ok(won >= 4, `${won} of 5`);
});

test('next to it bots leave each other alone, except the worst ones, and somebody who attacks them', () => {
  const meet = (temper: number, state: 'here' | 'away') => { const { sim, m } = landed(16), [a, b] = [0, 1].map((i) => sim.spawn({ name: `${i}`, bot: 'hard', weapon: { id: 'rifle', skin: 'stock' } })) as [Bit, Bit]; if (state === 'away') { sim.mega = null; sim.bugs = []; } for (const [i, o] of [a, b].entries()) { Object.assign(o, { x: m.x + 420 + i * 90, y: m.y, shield: 0, truce: 0 }); o.brain!.temper = temper; o.brain!.raid = false; } b.tokens = 900; b.hp = 45; let fought = 0; run(sim, 1.5, () => { m.rest = 9; if (a.brain!.target === b) fought++; }); return fought > 0; };
  assert.deepEqual([meet(0.5, 'here'), meet(0.5, 'away'), meet(1, 'here')], [false, true, true]);
});

test("it counts towards the weapon that bugs lend, and taking one's own share does not end the truce of who has just landed", () => {
  const { sim, join } = landed(30), b = join('b'), c = join('c', 400, 2); b.life.bugs.leak = FIRST_WEAPON.bugs - 1; hit(sim, b, 0.5); hit(sim, c, 1); const given = (o: Bit) => theirs(sim, o).filter((l) => l.kind === 'weapon' && l.weapon.given).length; assert.deepEqual([given(b), given(c)], [1, 0]);
  b.truce = 5; const l = theirs(sim, b).find((o) => o.kind === 'token')!; Object.assign(l, { age: 1, toX: l.x, toY: l.y }); Object.assign(b, { x: l.x, y: l.y }); sim.step(DT); assert.ok(b.tokens > 0 && b.truce > 4);
});

test('bullets hit it at its edge, from any side', () => {
  for (let turn = 0; turn < 8; turn++) { const a = (turn / 8) * Math.PI * 2, { sim, m, join } = landed(17 + turn), b = join('b', BUGS.monolith.radius + 60, a); b.a = a + Math.PI / 2 + 1.05; sim.shoot(b); m.rest = 9; run(sim, 0.5, () => { m.rest = 9; }); assert.ok(m.help.get(b), `${turn}`); }
});

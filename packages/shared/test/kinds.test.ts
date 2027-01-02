import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, BUGS, BUG_FLAG, Lens, MAX_HP, Rng, Sim, looseOf, ringAt, suppliesOut, unpackArmor, type Bit, type Bug, type BugId, type SimOptions } from '../src/index.ts';

const DT = 1 / 60, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
const Y = 4910;
/** Bugs of those kinds and nobody else, one `apart` from the other, in an open street, and somebody `away` from the first one. It looks at them. */
function meet(types: BugId[], away: number, apart = 0, o: Partial<SimOptions> = {}) {
  const sim = new Sim({ seed: 3, ...o }), all = [...sim.bugs]; sim.boxes = [];
  sim.bugs = types.map((t, i) => { const m = all.splice(all.findIndex((q) => q.type === t), 1)[0]!, x = 2000 - i * apart; return Object.assign(m, { x, y: Y, homeX: x, homeY: Y, goalX: x, goalY: Y, a: 0 }); });
  const me = sim.spawn({ name: 'me' }); Object.assign(me, { x: 2000 + away, y: Y, shield: 0, a: Math.PI });
  return { sim, bug: sim.bugs[0]!, me };
}
const rowOf = (sim: Sim, bug: Bug) => { const me = sim.bits[0]!; return new Lens(sim).snapshot(me, me, 1, 0, new Set(), false).bugs.find((r) => r[0] === bug.id)!; };
const spilled = (sim: Sim) => sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0);
const armour = (sim: Sim) => sim.loot.flatMap((l) => (l.kind === 'armor' ? [[l.armor, l.points]] : []));

test('the armour of a shell stops what comes from the front, and nothing from behind', () => {
  const { sim, bug, me } = meet(['shell'], 100); bug.worn = { id: 'light', points: 25 }; const { hp } = BUGS.shell;
  sim.hurt(bug, 20, me); assert.deepEqual([bug.hp, bug.worn.points], [hp, 5]); assert.equal(sim.fx.at(-1)!.e.k === 'hurt' && (sim.fx.at(-1)!.e as { armor?: 1 }).armor, 1, 'everybody sees that the armour took it');
  sim.hurt(bug, 20, me); assert.deepEqual([bug.hp, bug.worn.points], [hp - 15, 0]);
  bug.worn.points = 25; me.x = 1900; sim.hurt(bug, 20, me); assert.deepEqual([bug.hp, bug.worn.points], [hp - 15 - 20 * BUGS.shell.behind.times, 25]);
  // It counts from where it comes, wherever whoever did it is by then.
  sim.hurt(bug, 10, me, bug.x + 20, bug.y); assert.equal(bug.worn.points, 15);
});

test('a shell drops the armour in sight, and more of it to whoever gets behind', () => {
  for (const [side, points] of [[1, ARMOR.medium.points / 2], [-1, ARMOR.medium.points]] as const) {
    const { sim, bug, me } = meet(['shell'], 100 * side); bug.worn = { id: 'medium', points: ARMOR.medium.points };
    assert.deepEqual(unpackArmor(rowOf(sim, bug)[11]), bug.worn); sim.hurt(bug, 9999, me); assert.deepEqual(armour(sim), [['medium', points]]);
  }
});

test('a bullet hits the side it comes from, also when whoever shoots is right next to it', () => {
  for (const weapon of ['pistol', 'shotgun', 'smg'] as const) for (const away of [35, 40, 60, 150]) for (const side of [1, -1]) {
    const { sim, bug, me } = meet(['shell'], away * side), what = `${weapon} at ${away * side}`; bug.worn = { id: 'medium', points: 500 }; me.weapon = { id: weapon, skin: 'stock' }; me.a = side > 0 ? Math.PI : 0;
    sim.shoot(me); run(sim, 0.3, () => { Object.assign(bug, { a: 0, x: 2000, y: Y, kx: 0, ky: 0 }); me.hp = MAX_HP; }); assert.deepEqual([bug.worn.points < 500, bug.hp < BUGS.shell.hp], side > 0 ? [true, false] : [false, true], what);
  }
});

test('a helper and a meteor hit a shell from where they are, not from where their bit is', () => {
  for (const side of [1, -1]) {
    { const { sim, bug, me } = meet(['shell'], 200); bug.worn = { id: 'medium', points: 50 }; me.abilities = ['dash', 'helper']; sim.ability(me, 1); const helper = sim.bugs.find((m) => m.owner)!; me.quarrel = { with: bug, at: sim.time };
      run(sim, 1.5, () => { Object.assign(bug, { a: 0, x: 2000, y: Y, target: null, wait: 9 }); Object.assign(helper, { x: 2000 + 45 * side, y: Y }); }); assert.deepEqual([bug.worn.points < 50, bug.hp < BUGS.shell.hp], side > 0 ? [true, false] : [false, true], `helper ${side}`); }
    { const { sim, bug, me } = meet(['shell'], 200); bug.worn = { id: 'medium', points: 50 }; sim.meteors = [{ x: 2000 + 40 * side, y: Y, wait: 0, left: DT / 2, r: 62, by: me, friends: [], off: false }]; sim.step(DT);
      assert.deepEqual([bug.worn.points < 50, bug.hp < BUGS.shell.hp], side > 0 ? [true, false] : [false, true], `meteor ${side}`); assert.ok(bug.kx * side < -100, 'it pushes it, also when the armour takes it all'); }
  }
});

test('whoever walks around a shell gets behind it, and it does not bite backwards', () => {
  const { sim, bug, me } = meet(['shell'], 70); let behind = 0, a = 0; run(sim, 4, () => { a += (200 / 70) * DT; me.hp = MAX_HP; Object.assign(me, { x: bug.x + Math.cos(a) * 70, y: bug.y + Math.sin(a) * 70 }); const { worn } = bug, before = worn!.points; sim.hurt(bug, 0.01, me); if (worn!.points === before) behind++; });
  assert.ok(behind > 60, `${behind} ticks behind it`); assert.equal(bug.target, me);
});

test('a worm splits once, and its halves drop between them what one worm drops', () => {
  const { tokens, hp } = BUGS.worm; let patches = 0, flowed = 0;
  const { sim, bug, me } = meet(['worm'], 300, 0, { events: { flow: (k, n) => { if (k === 'bug') flowed += n; } } }); me.life.bugs = {};
  sim.hurt(bug, 9999, me); const halves = sim.bugs.filter((m) => m.whole === bug); assert.equal(halves.length, 2); assert.equal(spilled(sim), 0); assert.equal(sim.loot.length, 0); assert.equal(me.life.bugs.worm, undefined, 'there is worm left');
  for (const h of halves) { assert.equal(h.hp, hp / 2); assert.ok(h.r < bug.r); const row = rowOf(sim, h); assert.deepEqual([row[5], row[7] & BUG_FLAG.half], [1000, BUG_FLAG.half]); }
  run(sim, 0.4); assert.ok(Math.hypot(halves[0]!.x - halves[1]!.x, halves[0]!.y - halves[1]!.y) > 40, 'they jump apart');
  sim.hurt(halves[0]!, 9999, me); assert.equal(spilled(sim), tokens / 2); assert.equal(me.life.bugs.worm, undefined); sim.hurt(halves[1]!, 9999, me);
  assert.equal(spilled(sim), tokens); assert.equal(flowed, tokens); assert.equal(me.life.bugs.worm, 1, 'one worm, not three'); patches = sim.loot.filter((l) => l.kind === 'patch').length; assert.ok(patches >= 1, 'the first bug of a life has a Patch, also when it is a worm');
  sim.step(DT); assert.ok(!sim.bugs.some((m) => m.whole), 'they do not stay in the list');
});

test('there is no other worm while half of one is left, and it comes back somewhere else', () => {
  const { sim, bug, me } = meet(['worm'], 300), { back } = BUGS.worm; sim.hurt(bug, 9999, me); const [one, two] = bug.halves!; sim.remove(me); sim.hurt(one!, 9999, one!);
  run(sim, back + 5); assert.ok(bug.gone && !two!.gone); sim.hurt(two!, 9999, two!); run(sim, back - 2); assert.ok(bug.gone); run(sim, 8); assert.ok(!bug.gone && !bug.whole && !bug.halves); assert.ok(Math.hypot(bug.x - 2000, bug.y - Y) > 100); assert.equal(bug.hp, BUGS.worm.hp);
});

test('a miner finds tokens while nobody is around, up to a limit, and everybody sees how many', () => {
  const { digs, tokens } = BUGS.miner, flows: number[] = [], { sim, bug, me } = meet(['miner'], 2500, 0, { events: { flow: (k, n) => { if (k === 'bug') flows.push(n); } } }), at = [bug.x, bug.y];
  run(sim, 20); assert.ok(Math.abs(bug.pile - 20 / digs.seconds) < 1, `${bug.pile}`); run(sim, digs.most * digs.seconds); assert.equal(bug.pile, digs.most); assert.deepEqual([bug.x, bug.y], at, 'it never moves');
  me.x = bug.x + 100; assert.equal(rowOf(sim, bug)[11], digs.most); sim.hurt(bug, 9999, me); assert.equal(spilled(sim), tokens + digs.most); assert.deepEqual(flows, [tokens + digs.most], 'they all come from the bug');
});

test('waiting next to a miner is good for nothing, and it does not say that somebody is hidden', () => {
  const { sim, bug, me } = meet(['miner'], BUGS.miner.digs.alone - 20); run(sim, 30, () => { me.hp = MAX_HP; }); assert.equal(bug.pile, 0);
  run(sim, 30, () => { me.cloak = 1; }); assert.ok(bug.pile > 10, 'it goes on as if nobody was there');
});

test('a miner calls the small bugs around when it is attacked, unless it cannot see who did it', () => {
  const { calls } = BUGS.miner, calling = (sim: Sim) => sim.fx.filter(({ e }) => e.k === 'call').length;
  { const { sim, bug, me } = meet(['miner', 'daemon', 'leak', 'trojan', 'goose'], 200, 150), [, daemon, leak, trojan, goose] = sim.bugs; Object.assign(daemon!, { x: 1400, homeX: 1400 });
    sim.hurt(bug, 5, me); assert.equal(calling(sim), 1); assert.deepEqual([daemon, leak, trojan, goose].map((m) => m!.target === me), [true, true, false, false]);
    sim.hurt(bug, 5, me); assert.equal(calling(sim), 1, 'not at every blow'); let near = Infinity; run(sim, 4, () => { me.hp = MAX_HP; near = Math.min(near, Math.hypot(daemon!.x - me.x, daemon!.y - me.y)); }); assert.ok(near < 60, `the daemon arrives: ${near}`);
    run(sim, calls.seconds); sim.fx = []; sim.hurt(bug, 5, me); assert.equal(calling(sim), 1, 'and it calls again later'); }
  { const { sim, bug, me } = meet(['miner', 'daemon'], 200, 300); me.cloak = 2; for (let i = 0; i < 3; i++) sim.hurt(bug, 5, me); assert.equal(calling(sim), 1, 'heard once'); assert.equal(sim.bugs[1]!.target, null);
    me.cloak = 0; sim.hurt(bug, 5, me); assert.equal(calling(sim), 2); assert.equal(sim.bugs[1]!.target, me, 'the real call was still to come'); }
  { const { sim, bug, me } = meet(['miner'], 200); run(sim, 1, () => { me.cloak = 1; bug.hp = BUGS.miner.hp; sim.hurt(bug, 1, me); }); assert.equal(calling(sim), 1); run(sim, calls.echo, () => { me.cloak = 1; bug.hp = BUGS.miner.hp; sim.hurt(bug, 1, me); }); assert.equal(calling(sim), 2); }
});

test('the hook and the cold work on them, and a helper leaves the miner alone', () => {
  for (const type of ['shell', 'worm', 'miner'] as const) { const { sim, bug, me } = meet([type], 250); me.abilities = ['hook', 'dash']; bug.hp = 500; sim.ability(me, 0); const from = bug.x; run(sim, 0.4); assert.ok(bug.x - from > 100, `${type} is dragged`); }
  { const turned = (frost: number) => { const { sim, bug, me } = meet(['shell'], -150); bug.frost = frost; bug.target = me; bug.chase = 9; bug.a = 0.1; run(sim, 0.5); return Math.abs(bug.a - 0.1); }; assert.ok(turned(5) < turned(0) * 0.7, 'the cold also slows it when it turns'); }
  // The laser burns the armour in front and the skin behind, and the cold of the freezer slows down like the other one.
  { const shot = (side: number, id: 'laser' | 'freezer') => { const { sim, bug, me } = meet(['shell'], 150 * side); bug.worn = { id: 'medium', points: 50 }; me.weapon = { id, skin: 'stock' }; me.a = side > 0 ? Math.PI : 0; me.firing = true; run(sim, 0.6, () => { bug.a = 0; bug.target = null; bug.wait = 9; me.a = Math.atan2(bug.y - me.y, bug.x - me.x); }); return [bug.worn.points < 50, bug.hp < BUGS.shell.hp, bug.frost > 0]; };
    assert.deepEqual([shot(1, 'laser'), shot(-1, 'laser'), shot(1, 'freezer')], [[true, false, false], [false, true, false], [true, false, true]]); }
  const { sim, bug, me } = meet(['miner'], 150); me.abilities = ['dash', 'helper']; sim.ability(me, 1); run(sim, 3); assert.equal(bug.hp, BUGS.miner.hp);
});

test('the loose ones never come back to the same place, nor to another ring, nor in front of a person', () => {
  const sim = new Sim({ seed: 11 }), kinds = ['shell', 'worm', 'miner', 'trojan', 'sniffer'] as const, me = sim.spawn({ name: 'me' });
  for (const type of kinds) assert.equal(sim.bugs.filter((m) => m.type === type).length, looseOf(type));
  const list = sim.bugs.filter((m) => (kinds as readonly string[]).includes(m.type)), before = list.map((m) => [m.x, m.y]); sim.bugs = [...list]; for (const m of list) { sim.hurt(m, 9999, me); for (const h of m.halves ?? []) sim.hurt(h, 9999, me); m.respawn = 0.01; }
  run(sim, 0.1); let same = 0; for (const [i, m] of list.entries()) { assert.ok(!m.gone); assert.ok(Math.hypot(m.x - me.x, m.y - me.y) >= 890); assert.equal(ringAt(m.homeX, m.homeY), ringAt(before[i]![0]!, before[i]![1]!)); same += +(Math.hypot(m.x - before[i]![0]!, m.y - before[i]![1]!) < 100); } assert.ok(same <= 1);
});

/** What is on the ground goes to somebody, wherever it is. */
const pickUp = (sim: Sim, b: Bit) => { for (const l of sim.loot) Object.assign(l, { x: b.x, y: b.y, toX: b.x, toY: b.y, age: 1 }); sim.step(DT); };

test('the Patch of the first bug is given once in each life, also when that bug is a worm, and cannot be stored', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { sim, bug, me } = meet(['worm', 'shell'], 300, 400, { seed }), given = () => sim.loot.filter((l) => l.kind === 'patch' && l.given).length; me.shield = 9;
    sim.hurt(bug, 9999, me); assert.equal(given(), 0); sim.hurt(bug.halves![0]!, 9999, me); assert.equal(given(), 0, 'there is worm left'); sim.hurt(bug.halves![1]!, 9999, me); assert.equal(given(), 1);
    sim.hurt(sim.bugs.find((m) => m.type === 'shell')!, 9999, me); assert.equal(given(), 1, 'only the first bug');
    const found = sim.loot.filter((l) => l.kind === 'patch' && !l.given).length; pickUp(sim, me); assert.equal(me.patches.length, 1 + found); assert.equal(suppliesOut(me).patches.length, found, 'the rest was found');
  }
  // Whoever deletes only one half has not had it yet, and the one who ends the worm has.
  const { sim, bug, me } = meet(['worm', 'leak'], 300, 400), other = sim.spawn({ name: 'other' }); sim.hurt(bug, 9999, me); sim.hurt(bug.halves![0]!, 9999, me); sim.loot = []; sim.hurt(bug.halves![1]!, 9999, other); assert.deepEqual([me.life.bugs.worm, other.life.bugs.worm], [undefined, 1]); assert.equal(sim.loot.filter((l) => l.kind === 'patch' && l.given).length, 1);
  sim.loot = []; sim.hurt(sim.bugs.find((m) => m.type === 'leak')!, 9999, me); assert.equal(sim.loot.filter((l) => l.kind === 'patch' && l.given).length, 1);
});

test('nothing makes more armour than a shell wore, or than half a charge', () => {
  const rng = new Rng(8); let whole = 0, half = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const { sim, bug, me } = meet(['shell'], 100, 0, { seed }), { id } = bug.worn!, full = ARMOR[id].points; assert.equal(bug.worn!.points, full); let left = full;
    while (!bug.gone) { left = bug.worn!.points; const a = rng.range(-3.1, 3.1); sim.hurt(bug, rng.range(1, 25), me, bug.x + Math.cos(a) * 30, bug.y + Math.sin(a) * 30); assert.ok(bug.worn!.points <= left && bug.worn!.points >= 0); left = bug.worn!.points; }
    const fell = armour(sim); assert.deepEqual(fell, [[id, Math.max(left, full / 2)]]); if (left > full / 2) whole++; else half++;
    pickUp(sim, me); assert.deepEqual(me.armor, { id, points: Math.max(left, full / 2) }); assert.equal(armour(sim).length, 0);
  }
  assert.ok(whole > 5 && half > 5, `${whole} and ${half}`);
});

test('The Goose warns before it bites, with a circle as wide as its reach', () => {
  const { sim, me } = meet(['goose'], 80); let warned = -1, hurt = -1;
  run(sim, 3, () => { const i = Math.round(sim.time / DT); for (const { e } of sim.fx) { if (e.k === 'warn' && warned < 0) { warned = i; assert.ok(e.r < 100 && e.r > BUGS.goose.radius, 'the honk is for the small ones'); } if (e.k === 'hurt' && e.v === me.id && hurt < 0) hurt = i; } sim.fx = []; });
  assert.ok(warned > 0 && hurt > warned, `warned at ${warned}, hurt at ${hurt}`);
});

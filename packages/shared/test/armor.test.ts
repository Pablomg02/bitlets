import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ARMOR_IDS, BUGS, CHARGE, Lens, MAX_HP, Rng, Sim, SnapshotReader, SnapshotWriter, WEAPONS, absorb, armorFrom, exchange, fullArmor, isBetter, costOf, isSold, packArmor, remains, unpackArmor, walkSpeed, type Bit, type BugId, type Loot, type NoticeCode } from '../src/index.ts';

const SPOT = { x: 2820, y: 5000 };
function island() {
  const notices: NoticeCode[] = [], sim = new Sim({ seed: 9, bugs: false, events: { notice: (_b, code) => { notices.push(code); } } }); sim.vehicles = [];
  const put = (dx: number) => { const b = sim.spawn({ name: `b${dx}` }); Object.assign(b, { x: SPOT.x + dx, y: SPOT.y, shield: 0 }); return b; };
  const run = (seconds: number, each = () => {}) => { for (let i = 0; i < seconds * 60; i++) { each(); sim.step(1 / 60); } };
  return { sim, notices, put, run };
}
const pieces = (sim: Sim) => sim.loot.filter((l): l is Extract<Loot, { kind: 'armor' }> => l.kind === 'armor');
const atMachine = (sim: Sim, b: Bit) => { const m = sim.world.machines.find((q) => q.kind === 'hardware')!; Object.assign(b, { x: m.x, y: m.y + 48 }); };

test('armour is spent before health, and does not come back by itself', () => {
  const { sim, put, run } = island(), me = put(0), foe = put(300); me.armor = fullArmor('medium');
  sim.hurt(me, 30, foe); assert.deepEqual([me.hp, me.armor.points], [MAX_HP, 20]); assert.equal(sim.fx.at(-1)!.e.k === 'hurt' && (sim.fx.at(-1)!.e as { armor?: 1 }).armor, 1);
  sim.hurt(me, 30, foe); assert.deepEqual([me.hp, me.armor.points], [MAX_HP - 10, 0]); assert.ok(sim.fx.some((f) => f.e.k === 'hurt' && !f.e.armor));
  foe.x += 3000; run(12); assert.equal(me.hp, MAX_HP); assert.deepEqual(me.armor, { id: 'medium', points: 0 }, 'the piece stays on');
});

test('a piece goes from the bug that drops it to whoever wears it, and from there to whoever deletes that bit', () => {
  const sim = new Sim({ seed: 9 }), me = sim.spawn({ name: 'me' }), foe = sim.spawn({ name: 'foe' }), m = sim.bugs.find((b) => b.type === 'sniffer')!; sim.vehicles = []; sim.bugs = [m];
  Object.assign(m, SPOT); Object.assign(me, { x: SPOT.x + 60, y: SPOT.y, shield: 0 }); Object.assign(foe, { x: SPOT.x + 2000, y: SPOT.y, shield: 0 });
  sim.hurt(m, 999, me); for (let i = 0; i < 90; i++) sim.step(1 / 60); assert.deepEqual(me.armor, fullArmor('medium'));
  sim.hurt(me, 149, foe); assert.equal(me.armor!.points, 0); sim.hurt(me, 5, foe); assert.ok(me.gone); assert.deepEqual(pieces(sim).map((l) => [l.armor, l.points]), [['medium', 25]], 'half charged');
  Object.assign(foe, { x: me.x, y: me.y }); for (let i = 0; i < 90; i++) sim.step(1 / 60); assert.deepEqual(foe.armor, { id: 'medium', points: 25 }); assert.equal(pieces(sim).length, 0);
});

test('it is taken as well as the weapon or the ability, and a bomb vest destroys it', () => {
  const { sim, put } = island(), a = put(0), b = put(100), dead = sim.spawn({ name: 'c', weapon: { id: 'rifle', skin: 'stock' } }); Object.assign(dead, { x: SPOT.x, y: SPOT.y + 200, shield: 0, armor: fullArmor('light') });
  sim.hurt(dead, 999, a); sim.take(a, sim.loot.find((l) => l.kind === 'weapon')!); assert.equal(pieces(sim).length, 1); assert.ok(!sim.loot.some((l) => l.kind === 'ability'));
  sim.loot = []; a.bombs = 1; sim.offerPact(a, b); sim.use(b); assert.equal(b.vest, true); b.armor = fullArmor('heavy'); sim.explode(b); assert.ok(b.gone); assert.equal(pieces(sim).length, 0);
});

test('changing pieces loses no points and never makes any', () => {
  const rng = new Rng(3), some = () => { const id = rng.pick(ARMOR_IDS); return { id, points: Math.floor(rng.range(0, ARMOR[id].points + 1)) }; };
  for (let i = 0; i < 3000; i++) {
    const mine = some(), other = some(); if (!isBetter(mine, other)) continue;
    const { worn, left } = exchange(mine, other); assert.equal(worn.points + left!.points, mine.points + other.points); assert.ok(worn.points >= mine.points);
    for (const p of [worn, left!]) assert.ok(p.points <= ARMOR[p.id].points && p.points >= 0); assert.equal(isBetter(worn, left!), false, 'it would change for ever');
  }
  assert.equal(isBetter(fullArmor('medium'), fullArmor('light')), false); assert.equal(isBetter({ id: 'light', points: 25 }, remains({ id: 'heavy', points: 0 })), true);
});

test('stepping on a better piece changes it, and leaves the old one there', () => {
  const { sim, put, run, notices } = island(), me = put(0), foe = put(120); me.armor = { id: 'light', points: 10 }; foe.armor = fullArmor('medium');
  sim.hurt(foe, 999, me); run(1.5, () => { me.x = foe.x; me.y = foe.y; }); assert.deepEqual(me.armor, { id: 'medium', points: 25 }); assert.deepEqual(pieces(sim).map((l) => [l.armor, l.points]), [['light', 10]]); assert.ok(notices.includes('took_armor'));
});

test('what is left behind lasts as long as anything that has just fallen, but nothing is left of an empty one', () => {
  const { sim, put, run } = island(), me = put(0), swap = (points: number) => { sim.loot = []; me.armor = { id: 'light', points }; sim.leave(me.x, me.y, fullArmor('medium')); sim.loot[0]!.age = 39; run(0.3); assert.equal(me.armor.id, 'medium'); };
  swap(25); run(5); assert.deepEqual(pieces(sim).map((l) => l.armor), ['light']); swap(0); assert.equal(pieces(sim).length, 0);
});

test('a meteor pushes whoever it hits, also when armour takes it all, but nobody behind a shield', () => {
  const pushed = (armor: boolean, shield: number) => { const { sim, put, run } = island(), by = put(-900), b = put(20); if (armor) b.armor = fullArmor('medium'); b.shield = shield; sim.meteors.push({ ...SPOT, wait: 0, left: 0.01, r: 62, by, friends: [], off: false }); run(0.2); return b.x - SPOT.x - 20; };
  assert.ok(pushed(false, 0) > 10); assert.ok(pushed(true, 0) > 10); assert.equal(pushed(true, 5), 0);
});

test('machines sell the light and the medium one, and charge the one that is worn', () => {
  const { sim, put, notices } = island(), me = put(0); atMachine(sim, me); me.tokens = 1000;
  assert.equal(sim.buy(me, 'charge'), false); assert.equal(notices.at(-1), 'armor_none'); assert.equal(isSold('heavy'), false); assert.equal(sim.buy(me, 'heavy'), false);
  assert.ok(sim.buy(me, 'light')); assert.equal(me.tokens, 1000 - costOf('light', 'machine')!); assert.equal(sim.buy(me, 'light'), false); assert.equal(notices.at(-1), 'armor_worn');
  me.armor!.points = 9; assert.ok(sim.buy(me, 'medium')); assert.deepEqual(me.armor, fullArmor('medium')); assert.deepEqual(pieces(sim).map((l) => l.points), [9]);
  const before = me.tokens; assert.equal(sim.buy(me, 'charge'), false); assert.equal(notices.at(-1), 'armor_full'); assert.equal(me.tokens, before);
  me.armor!.points = 10; assert.ok(sim.buy(me, 'charge')); assert.equal(me.armor!.points, 10 + CHARGE.points); assert.ok(sim.buy(me, 'charge')); assert.equal(me.armor!.points, ARMOR.medium.points); assert.equal(me.tokens, before - 2 * costOf('charge', 'machine')!);
  assert.ok((ARMOR.light.points / CHARGE.points) * CHARGE.price < ARMOR.light.price, 'charging is cheaper than another one');
});

test('better pieces have more points and cost more, and the heavy one slows down', () => {
  ARMOR_IDS.forEach((id, i) => { const worse = ARMOR[ARMOR_IDS[i - 1]!]; if (worse) assert.ok(ARMOR[id].points > worse.points && ARMOR[id].price > worse.price); });
  assert.ok(walkSpeed('pistol', false, null, 'heavy') < walkSpeed('pistol', false)); assert.equal(walkSpeed('pistol', false, null, 'light'), walkSpeed('pistol', false));
  const { sim, put, run } = island(), a = put(0), b = put(0); a.armor = fullArmor('heavy'); b.x += 100; const from = [a.y, b.y]; run(1, () => { a.my = b.my = -1; }); assert.ok(from[0]! - a.y < from[1]! - b.y); void sim;
});

test('only The Firewall and The Goose drop the heavy one', () => {
  const rng = new Rng(5), of = (type: BugId) => { const seen = new Set<string>(); for (let i = 0; i < 2000; i++) seen.add(armorFrom(rng, type)?.id ?? 'none'); return [...seen].sort(); };
  const got = Object.fromEntries((Object.keys(BUGS) as BugId[]).map((t) => [t, of(t)]));
  assert.deepEqual(got, { leak: ['none'], daemon: ['light', 'none'], firewall: ['heavy'], goose: ['heavy'], trojan: ['light', 'medium'], sniffer: ['medium'], ransomware: ['medium'], overflow: ['medium'],
    // The one that a shell drops is the one it wears: see kinds.test.ts.
    shell: ['none'], worm: ['none'], miner: ['none'],
    // One of its three prizes: see mega.test.ts.
    monolith: ['none'] });
});

test('no weapon deletes somebody in full health and full armour with less than two hits', () => {
  for (const w of Object.values(WEAPONS)) assert.ok(w.damage * ('pellets' in w ? w.pellets : 1) < MAX_HP); assert.equal(absorb(null, 7), 7);
});

test('nothing is left from the life before', () => { const { sim, put } = island(), me = put(0); me.armor = fullArmor('heavy'); me.gone = true; sim.place(me, 0); assert.equal(me.armor, null); });

test('it travels in the snapshots, also on others and on the ground', () => {
  const { sim, put } = island(), me = put(0), foe = put(200), dead = put(400); me.armor = { id: 'heavy', points: 60.4 }; foe.armor = { id: 'light', points: 0 }; dead.armor = fullArmor('medium'); sim.hurt(dead, 999, foe); sim.hurt(me, 5, foe);
  const s = new Lens(sim).snapshot(me, me, 1, 0, new Set(), false), back = new SnapshotReader().read(new SnapshotWriter().write(s)); assert.deepEqual([back.bits, back.loot, back.fx], [s.bits, s.loot, s.fx]);
  assert.deepEqual(back.me!.armor, { id: 'heavy', points: 56 }); assert.deepEqual(unpackArmor(back.bits.find((r) => r[0] === foe.id)![12]), { id: 'light', points: 0 }); assert.deepEqual(back.loot.filter((r) => r[1] === 5).map((r) => r.slice(4)), [[1, 25]]);
  for (const id of ARMOR_IDS) for (const points of [0, 1, ARMOR[id].points]) assert.deepEqual(unpackArmor(packArmor({ id, points })), { id, points }); assert.equal(unpackArmor(packArmor(null)), null);
});

test('a bot wears what it finds and charges it', () => {
  const { sim } = island(), b = sim.spawn({ name: 'b', bot: 'hard' }); atMachine(sim, b); Object.assign(b, { shield: 0, tokens: 60, armor: { id: 'medium', points: 5 }, patches: ['patch', 'patch', 'patch'] });
  for (let i = 0; i < 300; i++) sim.step(1 / 60); assert.ok(b.armor!.points >= 30, `${b.armor!.points} points`);
});

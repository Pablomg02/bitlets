import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, DEAR, DEFAULT_LOOK, EXTRAS, EXTRA_KINDS, FREE_COLORS, GOODS, GOOD_IDS, Lens, PARTS, Sim, SnapshotReader, SnapshotWriter, canStartWith, isGood, isOpen, isUnlock, readLook, wearable, within, type Good, type Look, type Part } from '../src/index.ts';

const all = Object.entries(PARTS).flatMap(([kind, list]) => (list as readonly (string | number)[]).map((id) => `${kind}:${id}` as Part));

test('the shop sells looks that exist, at a price, and nothing that a challenge gives', () => {
  for (const g of GOOD_IDS) { assert.ok(all.includes(g), g); assert.ok(!isUnlock(g), `${g} is given by a challenge`); assert.ok(Number.isInteger(GOODS[g]) && GOODS[g] > 0, g); assert.ok(!g.startsWith('weapon:'), 'never a weapon'); }
  // Everything that has no other way of being had is for sale.
  for (const kind of EXTRA_KINDS) for (const id of EXTRAS[kind]) assert.ok(isGood(`${kind}:${id}`), `${kind}:${id}`);
  for (let i = 0; i < COLORS.length; i++) assert.equal(isGood(`color:${i}`), i >= FREE_COLORS, `colour ${i}`);
  for (const odd of [null, 7, {}, 'constructor', '__proto__', 'hat:pirate', '']) assert.equal(isGood(odd), false);
});

test('there is something for the first evening, a step for every pocket and something to dream of', () => {
  const prices = GOOD_IDS.map((g) => GOODS[g]); assert.ok(prices[0]! <= 250 && prices.at(-1)! >= 20_000); assert.ok(prices.filter((p) => p < 1000).length >= 6);
  for (let i = 1; i < prices.length; i++) assert.ok(prices[i]! <= prices[i - 1]! * 1.35, `from ${prices[i - 1]} to ${prices[i]}`);
  assert.ok(prices.some((p) => p >= DEAR) && prices.some((p) => p < DEAR));
});

test('says what is within reach and what comes next', () => {
  const none = new Set<string>(), [first, second] = GOOD_IDS as [Good, Good];
  assert.deepEqual(within(0, none), { now: null, next: first }); assert.deepEqual(within(GOODS[first], none), { now: first, next: second }); assert.deepEqual(within(GOODS[first], new Set([first])), { now: null, next: second });
  assert.deepEqual(within(1e9, none), { now: GOOD_IDS.at(-1), next: null }); assert.deepEqual(within(1e9, new Set(GOOD_IDS)), { now: null, next: null });
});

const RICH: Look = { shape: 'cloud', color: FREE_COLORS, eyes: 'webcam', hat: 'tophat', finish: 'checker', paint: 'gold', trail: 'cable', wipe: 'void', lift: 'saucer', tag: 'verified' };
test('nobody wears what they have not bought', () => {
  const plain = { shape: DEFAULT_LOOK.shape, color: DEFAULT_LOOK.color, eyes: DEFAULT_LOOK.eyes, hat: 'none' };
  assert.deepEqual(wearable(RICH), plain); assert.deepEqual(wearable(RICH, new Set(['trail:cable', 'color:9'])), { ...plain, color: 9, trail: 'cable' });
  assert.deepEqual(wearable(RICH, new Set(GOOD_IDS)), RICH); assert.ok(isOpen('color:3') && !isOpen('color:9')); assert.ok(!canStartWith('raygun', new Set(GOOD_IDS)));
});

test('a look can be read from anything', () => {
  assert.deepEqual(readLook(RICH), RICH); for (const odd of [undefined, null, 7, 'x', [], { shape: {}, color: '1', hat: 'constructor', trail: 'gold', wipe: 3, tag: ['exe'], paint: '__proto__' }]) assert.deepEqual(readLook(odd), DEFAULT_LOOK);
  assert.deepEqual(readLook({ color: COLORS.length }).color, DEFAULT_LOOK.color);
});

test('bots never wear what is for sale', () => {
  const sim = new Sim({ seed: 3 }); for (let i = 0; i < 12; i++) sim.fillWithBots(40 * (i + 1), true);
  for (const b of sim.bits) assert.deepEqual(readLook(b.look), b.look); for (const b of sim.bits) for (const [kind, id] of Object.entries(b.look)) assert.ok(!isGood(`${kind}:${id}`), `${kind}:${id}`);
});

test('deleting somebody shows how, unless whoever did it is hidden', () => {
  const how = (look: Look, hidden: boolean) => {
    const sim = new Sim({ seed: 1, bugs: false }), a = sim.spawn({ name: 'a', look }), b = sim.spawn({ name: 'b' }); a.shield = b.shield = 0; if (hidden) a.cloak = 2; sim.fx = []; sim.hurt(b, 500, a);
    assert.ok(b.gone); return sim.fx.map((f) => f.e).find((e) => e.k === 'boom') as { wipe?: string };
  };
  assert.equal(how({ ...DEFAULT_LOOK, wipe: 'void' }, false).wipe, 'void'); assert.ok(!('wipe' in how({ ...DEFAULT_LOOK, wipe: 'void' }, true))); assert.ok(!('wipe' in how(DEFAULT_LOOK, false)));
});

test('the way of deleting travels in a snapshot', () => {
  const sim = new Sim({ seed: 1, bugs: false }), me = sim.spawn({ name: 'me' }), writer = new SnapshotWriter(), reader = new SnapshotReader(), known = new Set<number>();
  for (const [i, wipe] of [...EXTRAS.wipe, undefined].entries()) { sim.fx = []; sim.emit(me.x, me.y, { k: 'boom', x: me.x, y: me.y, r: 34, ...(wipe ? { wipe } : {}) }); const s = new Lens(sim).snapshot(me, me, i + 1, 0, known, false), back = reader.read(writer.write(s)); assert.equal((back.fx[0] as { wipe?: string }).wipe, wipe); }
});

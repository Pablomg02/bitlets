import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, ARMOR, BONUS, Lens, MARKET, Sim, SnapshotReader, SnapshotWriter, WARES, WEAPONS, abilityOut, bonusOf, costOf, getWorld, isFree, isSold, priceOf, ringAt, SQUARE, type Bit, type NoticeCode, type Ware, TRAIT_IDS } from '../src/index.ts';
import { onRoad } from '../src/world.ts';
import { deal, stepMarket } from '../src/sim/market.ts';

/** An open market with nobody else around, and somebody next to it who has won that much. */
function meet(won = 3000, seed = 4) {
  const notices: NoticeCode[] = [], sim = new Sim({ seed, events: { notice: (_b, code) => { notices.push(code); } } }), m = sim.market!; sim.bugs = []; stepMarket(m, MARKET.first + 1);
  const put = (tokens: number, brought = 0): Bit => { const b = sim.spawn({ name: 'me' }), [x, y] = getWorld().stalls[m.at]!; Object.assign(b, { x, y: y + 60, tokens }); b.life.brought = brought; b.life.won = tokens - brought; return b; };
  return { sim, m, notices, put, me: put(won) };
}

test('it sells only what machines do not, for more than what it is worth', () => {
  assert.deepEqual(new Set(MARKET.shelves.flat()), new Set(WARES));
  for (const w of WARES) {
    assert.ok(w in ABILITIES ? !isFree(w as never) : !isSold(w as never), w); const worth = w in ABILITIES ? (ABILITIES[w as 'helper'] as { price: number }).price : priceOf(w as never)!; assert.ok(MARKET.price[w] > worth, w);
    assert.ok(MARKET.price[w] > costOf('raygun', 'machine')!, 'nothing in a machine is as dear');
  }
});

test('its places are one on each road out of the square, close to it, in the open and not next to a machine', () => {
  const w = getWorld(); assert.equal(w.stalls.length, MARKET.stalls);
  w.stalls.forEach(([x, y], i) => {
    assert.equal(ringAt(x, y), 'middle'); const far = Math.hypot(x - SQUARE.x, y - SQUARE.y); assert.ok(far > 800 && far < 1400, `${far}`); assert.ok(!onRoad(x, y, 40)); assert.ok(w.machines.every((m) => Math.hypot(m.x - x, m.y - y) > 600)); assert.ok(w.stalls.every(([p, q], k) => k === i || Math.hypot(p - x, q - y) >= 1000));
    assert.ok(w.free(x, y + 50, 20), 'there is room in front'); assert.ok(!w.free(x, y, 5), 'nobody walks through it');
  });
});

test('it opens for a while with one of each thing, closes and opens somewhere else', () => {
  const { sim } = meet(), m = sim.market!; const seen = new Set<Ware>(), places = new Set<number>();
  for (let i = 0; i < 40; i++) {
    assert.ok(m.open); assert.equal(m.stock.length, MARKET.shelves.length); m.stock.forEach((w, k) => { assert.ok((MARKET.shelves[k] as readonly Ware[]).includes(w)); seen.add(w); }); const was = m.at; places.add(was);
    stepMarket(m, MARKET.open + 0.1); assert.ok(!m.open); assert.notEqual(m.at, was); assert.deepEqual(m.stock, []); stepMarket(m, MARKET.closed + 0.1);
  }
  assert.equal(seen.size, WARES.length); assert.equal(places.size, MARKET.stalls);
});

test('each thing is for whoever asks first, and it is theirs like anything found', () => {
  const { sim, m, me, notices, put } = meet(), other = put(3000); m.stock = ['laser', 'meteors', 'heavy'];
  assert.ok(sim.deal(me, 'laser') && sim.deal(me, 'meteors') && sim.deal(me, 'heavy')); assert.equal(me.tokens, 3000 - MARKET.price.laser - MARKET.price.meteors - MARKET.price.heavy);
  assert.deepEqual([me.weapon.id, abilityOut(me), me.armor], ['laser', 'meteors', { id: 'heavy', points: ARMOR.heavy.points }]); assert.ok(me.ammo.energy > 0 || WEAPONS.laser.ammo !== 'energy'); assert.deepEqual(m.stock, []); assert.ok(m.left <= 5);
  assert.ok(!sim.deal(other, 'laser')); assert.equal(notices.at(-1), 'market_sold'); assert.equal(other.tokens, 3000); assert.equal(bonusOf(me.life, me.tokens), Math.floor(me.tokens * BONUS.at(-1)!.part), 'spending does not lower the step of the bonus');
});

test('it only takes what was won on the island', () => {
  const { sim, m, notices, put } = meet(); m.stock = ['heavy']; const price = MARKET.price.heavy;
  const rich = put(price + 100, 500); assert.ok(!sim.deal(rich, 'heavy')); assert.equal(notices.at(-1), 'market_won'); const poor = put(price - 1); assert.ok(!sim.deal(poor, 'heavy')); assert.equal(notices.at(-1), 'not_enough');
  const both = put(price + 500, 500); assert.ok(sim.deal(both, 'heavy')); assert.equal(both.tokens, 500); assert.equal(both.life.paid ?? 0, 0, 'what it brought is still there'); assert.equal(bonusOf(both.life, both.tokens), 0);
});

test('having one on loan is no reason not to buy it', () => {
  for (const given of [undefined, true] as const) { const { sim, m, me, notices } = meet(), ware = m.stock.find((w) => w in WEAPONS)! as 'freezer'; sim.hold(me, { id: ware, skin: 'stock', ...(m.trait ? { trait: m.trait } : {}), ...(given ? { given } : {}) }); assert.equal(deal(sim, me, ware), !!given); if (given) assert.equal(me.weapon.given, undefined); else assert.equal(notices.at(-1), 'already_yours'); }
});

test('nobody buys from far, from a closed one or what it does not have', () => {
  const { sim, m, me } = meet(); m.stock = ['laser', 'helper', 'heavy']; assert.ok(!sim.deal(me, 'freezer')); me.y += MARKET.reach + 40; assert.ok(!sim.deal(me, 'heavy')); assert.equal(sim.hint(me)?.k === 'market', false); me.y -= MARKET.reach + 40;
  assert.deepEqual(sim.hint(me), { k: 'market' }); m.open = false; assert.ok(!deal(sim, me, 'heavy')); assert.notEqual(sim.hint(me)?.k, 'market'); assert.equal(me.tokens, 3000);
});

test('a scooter left next to it does not get in the way of whoever walks up to it', () => {
  const { sim, m, me } = meet(), [x, y] = getWorld().stalls[m.at]!; me.y = y + 42; me.calm = 99;
  for (const d of [20, 34, 50]) { sim.vehicles = [{ id: 9, kind: 'scooter', x: x + 10 + d, y: me.y, a: 0, battery: 1, speed: 0, driver: null, passenger: null }]; me.x = x + 10; assert.deepEqual(sim.hint(me), { k: 'market' }, String(d)); }
  me.y = y + 105; sim.vehicles[0]!.y = me.y; assert.equal(sim.hint(me)?.k, 'ride', 'from further away, the vehicle');
});

test('everybody sees where it is and what is left', () => {
  const { sim, m, me } = meet(); m.stock = ['laser', 'heavy']; const far = sim.spawn({ name: 'far' }); far.x = 900; const read = () => new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(far, far, 1, 1, new Set(), true)));
  assert.deepEqual(read().market, [m.at, 1, Math.ceil(m.left), (1 << WARES.indexOf('laser')) | (1 << WARES.indexOf('heavy')), m.trait ? TRAIT_IDS.indexOf(m.trait) + 1 : 0]); sim.deal(me, 'laser'); assert.equal(read().market![3], 1 << WARES.indexOf('heavy'));
  assert.deepEqual(new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(me, me, 1, 1, new Set(), true))).me!.use, { k: 'market' });
});

test('bots that have won enough go and buy', () => {
  let bought = 0; for (let seed = 1; seed <= 3; seed++) {
    const sim = new Sim({ seed, bots: 'hard', events: { bought: (_b, item) => { if ((WARES as readonly string[]).includes(item)) bought++; } } }); sim.fillWithBots(12, true); sim.bugs = []; sim.mega = null; stepMarket(sim.market!, MARKET.first + 1);
    const [x, y] = getWorld().stalls[sim.market!.at]!; sim.bits = sim.bits.slice(0, 1); const b = sim.bits[0]!; Object.assign(b, { x: x + 400, y: y + 500, tokens: 900 }); b.life.won = 900; for (let i = 0; i < 60 * 30; i++) sim.step(1 / 30);
  }
  assert.ok(bought >= 2, String(bought));
});

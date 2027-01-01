import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, AMMO_IDS, ARMOR, machineBeside, Lens, PORTABLE, SHELVES, SHOP, Sim, SnapshotReader, SnapshotWriter, WEAPONS, bombPrice, costOf, entryWith, fullArmor, isSold, priceOf, saleValue, type Bit, type ItemId, type NoticeCode, type SimEvents, type Ware, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, FAR = { x: 2820, y: 5000 };
function island() {
  const notices: NoticeCode[] = [], paid: [Parameters<SimEvents['bought']>[1], number][] = [], sim = new Sim({ seed: 4, bugs: false, events: { notice: (_b, code) => { notices.push(code); }, bought: (_b, item, cost) => { paid.push([item, cost]); } } }); sim.vehicles = [];
  const put = (name = 'me') => { const b = sim.spawn({ name }); Object.assign(b, { ...FAR, shield: 0, tokens: 500 }); return b; };
  const run = (seconds: number, each = () => {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each(); sim.step(DT); } };
  return { sim, notices, paid, put, run };
}
const all = Object.values(SHELVES).flat() as ItemId[];

test('every machine sells everything, and whatever is not on a shelf nobody sells', () => {
  const { sim, put } = island(), b = put();
  for (const m of sim.world.machines) for (const item of all) { Object.assign(b, { x: m.x, y: m.y + 48, tokens: 5000, patches: [], armor: item === 'charge' ? { id: 'light', points: 0 } : null, bombs: 0 }); b.ammo.pistol = 0; b.weapon = b.base; b.found = null; assert.equal(sim.buy(b, item), true, `${item} from ${m.kind}`); }
  for (const item of ['heavy', 'sniper', 'pistol', 'toString', '', 'constructor'] as ItemId[]) { b.tokens = 5000; assert.equal(sim.buy(b, item), false); assert.equal(sim.order(b, item), false); assert.equal(b.tokens, 5000); }
  Object.assign(b, FAR); assert.equal(sim.buy(b, 'patch'), false, 'too far');
});

test('a machine is cheaper than what things are worth, and ordering costs half as much again', () => {
  for (const item of all) { const worth = priceOf(item, 0, 'rifle')!, here = costOf(item, 'machine', 0, 'rifle')!; assert.ok(here < worth, item); assert.ok(Math.abs(here / worth - SHOP.cost.machine) < 0.14, `${item}: ${here} of ${worth}`); }
  for (const item of PORTABLE) { const here = costOf(item, 'machine', 0, 'rifle')!, there = costOf(item, 'portable', 0, 'rifle')!; assert.ok(there > here && Math.abs(there / here - 1.5) < 0.11, `${item}: ${there} against ${here}`); }
  assert.deepEqual([0, 1, 2, 3].map((n) => costOf('bomb', 'machine', n)), [0, 1, 2, 3].map((n) => bombPrice(n) * SHOP.cost.machine)); assert.equal(costOf('ammo', 'machine'), null);
  assert.ok(PORTABLE.every((item) => !(item in WEAPONS)), 'weapons are only in the machines'); assert.ok(PORTABLE.every(isSold));
});

test('ordering is dearer for every class of bullets, never more than double', () => {
  for (const kind of AMMO_IDS) { const here = costOf('ammo', 'machine', 0, kind)!, there = costOf('ammo', 'portable', 0, kind)!; assert.ok(there > here && there <= here * 2, kind); }
});

test('what a machine sells is within reach also where the `use` key would do something else', () => {
  const sim = new Sim({ seed: 4, bugs: false }), b = sim.spawn({ name: 'me' }), m = sim.world.machines.findIndex((q) => sim.vehicles.some((v) => Math.hypot(v.x - q.x, v.y - q.y - 40) < 70)), at = sim.world.machines[m]!;
  const v = sim.vehicles.find((q) => Math.hypot(q.x - at.x, q.y - at.y - 40) < 70)!; Object.assign(b, { x: (at.x + v.x) / 2, y: at.y + 70, tokens: 100 }); assert.equal(sim.hint(b)!.k, 'ride'); assert.equal(machineBeside(b), m); assert.ok(sim.buy(b, 'patch'));
  assert.equal(machineBeside({ x: at.x, y: at.y + 20 + SHOP.reach + 1 }), null); assert.equal(machineBeside(FAR), null);
});

test('buying to sell never pays, and cheap machines do not let more power into a match', () => {
  for (const w of SHELVES.hardware) if (w !== 'ammo') { assert.ok(costOf(w, 'machine')! > saleValue(w), w); assert.equal(entryWith(w as WeaponId), 500 - priceOf(w)!); }
});

test('an order arrives a while later, and is paid once and only then', () => {
  const { sim, put, run, paid, notices } = island(), b = put(), cost = costOf('light', 'portable')!;
  assert.ok(sim.order(b, 'light')); assert.equal(b.tokens, 500); assert.equal(sim.order(b, 'patch'), false); assert.equal(notices.at(-1), 'order_busy');
  run(SHOP.seconds - 0.1); assert.equal(b.armor, null); assert.equal(b.tokens, 500); run(0.2, () => { b.mx = 1; }); assert.deepEqual(b.armor, fullArmor('light')); assert.equal(b.tokens, 500 - cost); run(6); assert.deepEqual(paid, [['light', cost]]);
});

test('any hit cancels it, also one that armour takes, but not one that a shield stops', () => {
  const { sim, put, run, notices, paid } = island(), b = put(), foe = put('foe'); foe.x += 400; b.armor = fullArmor('medium');
  sim.order(b, 'patch'); run(1); sim.hurt(b, 1, foe); assert.equal(b.order, null); assert.equal(notices.at(-1), 'order_hit'); run(5); assert.deepEqual([paid, b.tokens, b.patches], [[], 500, []]);
  sim.order(b, 'patch'); b.shield = 1; sim.hurt(b, 50, foe); assert.ok(b.order); run(SHOP.seconds + 0.1); assert.equal(b.patches.length, 1);
});

test('nothing arrives after an upload or a deletion', () => {
  const { sim, put, run, paid, notices } = island(), b = put(), foe = put('foe'); foe.x += 400;
  sim.order(b, 'patch'); sim.toggleUpload(b); assert.equal(b.order, null); assert.equal(notices.at(-1), 'order_dropped'); assert.equal(sim.order(b, 'patch'), false); assert.equal(notices.at(-1), 'order_upload'); sim.toggleUpload(b);
  for (const end of [() => sim.hurt(b, 9999, foe), () => sim.forfeit(b)]) { sim.order(b, 'patch'); end(); assert.ok(b.gone); assert.equal(b.order, null); assert.equal(sim.order(b, 'patch'), false); sim.place(b, 500); b.shield = 0; run(SHOP.seconds + 1); assert.deepEqual([paid, b.tokens], [[], 500]); }
});

test('if it cannot be paid or does not fit when it arrives, nothing is charged', () => {
  const { sim, put, run, paid, notices } = island(), b = put();
  sim.order(b, 'patch'); b.tokens = 3; run(SHOP.seconds + 0.1); assert.deepEqual([paid, b.tokens, b.order], [[], 3, null]); assert.equal(notices.at(-1), 'not_enough');
  b.tokens = 500; sim.order(b, 'patch'); b.patches = ['reboot', 'reboot', 'reboot']; run(SHOP.seconds + 0.1); assert.deepEqual([paid, b.tokens], [[], 500]); assert.equal(notices.at(-1), 'patches_full');
  b.patches = []; assert.equal(sim.order(b, 'charge'), false); assert.equal(notices.at(-1), 'armor_none'); b.tokens = 1; assert.equal(sim.order(b, 'patch'), false); assert.equal(notices.at(-1), 'not_enough');
});

test('bullets are for the weapon it had when it asked, at that price', () => {
  const { sim, put, run, paid } = island(), b = sim.spawn({ name: 'b', weapon: { id: 'raygun', skin: 'stock' } }); void put; Object.assign(b, { ...FAR, shield: 0, tokens: 500 }); sim.swap(b); b.ammo.pistol = 0; b.ammo.energy = 0;
  sim.order(b, 'ammo'); sim.swap(b); run(SHOP.seconds + 0.1); assert.equal(b.ammo.pistol, AMMO.pistol.pack * 2); assert.equal(b.ammo.energy, 0); assert.deepEqual(paid, [['ammo', costOf('ammo', 'portable', 0, 'pistol')]]);
  const knife: Bit = sim.spawn({ name: 'k', weapon: { id: 'knife', skin: 'stock' } }); Object.assign(knife, { tokens: 500 }); assert.equal(sim.order(knife, 'ammo'), false);
});

test('it travels in the snapshots', () => {
  const { sim, put, run } = island(), b = put(), w = new SnapshotWriter(), r = new SnapshotReader(), see = () => { const s = new Lens(sim).snapshot(b, b, 1, 0, new Set(), false), back = r.read(w.write(s)); assert.deepEqual(back.me, s.me); return back.me!.order; };
  assert.equal(see(), null); sim.order(b, 'patch'); run(1); assert.deepEqual(see(), { item: 'patch', left: 3 }); run(4); assert.equal(see(), null); b.armor = { id: 'light', points: 1 }; sim.order(b, 'charge'); assert.equal(see()!.item, 'charge'); assert.ok(ARMOR.light);
});

test('a bot far from every machine orders what it needs', () => {
  const { sim, run } = island(), b = sim.spawn({ name: 'b', bot: 'hard' }), far = (x: number, y: number) => Math.min(...sim.world.machines.map((m) => Math.hypot(m.x - x, m.y - y)));
  let at = { ...FAR }; for (let x = 400; x < 11600; x += 200) for (let y = 400; y < 8000; y += 200) if (sim.world.free(x, y, 60) && far(x, y) > far(at.x, at.y)) at = { x, y };
  assert.ok(far(at.x, at.y) > 1500); Object.assign(b, { ...at, shield: 0, tokens: 60 }); let asked = false; run(3, () => { asked ||= !!b.order; }); assert.ok(asked);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, AMMO_IDS, ARMOR, ARMOR_IDS, CHARGE, MAX_ENTRY, MAX_PATCHES, PATCHES, PATCH_IDS, SHELVES, SHOP, WEAPON_IDS, Sim, armorPrice, armorSale, bulletsPrice, costOf, entryWith, hasSupplies, isBase, isCutShort, isSold, maxStoredBullets, noStock, noSupplies, packSupplies, saleValue, startBullets, suppliesOf, suppliesOut, suppliesPrice, whyNot, type AmmoId, type Bit, type Bullets, type Loot, type Stock, type Supplies } from '../src/index.ts';

const plenty = (): Stock => { const s = noStock(); for (const p of PATCH_IDS) s.patches[p] = 9; for (const k of AMMO_IDS) s.ammo[k] = maxStoredBullets(k); return s; };
const ammo = (o: Partial<Bullets>): Bullets => ({ ...noSupplies().ammo, ...o });
const DT = 1 / 60, quiet = () => { const sim = new Sim({ seed: 3, bugs: false }); sim.vehicles = []; return sim; };
/** A person somewhere quiet. */
const enter = (sim: Sim, supplies?: Supplies, weapon: 'pistol' | 'knife' | 'rifle' = 'pistol') => { const b = sim.spawn({ name: 'P', weapon: { id: weapon, skin: 'stock' }, ...(supplies ? { supplies } : {}) }); Object.assign(b, { x: 2820, y: 5060, shield: 0 }); return b; };
/** Walks over whatever is on the ground. */
const collect = (sim: Sim, b: Bit) => { for (const l of [...sim.loot]) if (l.kind === 'patch' || l.kind === 'ammo') { l.age = 1; Object.assign(b, { x: l.x, y: l.y }); sim.step(DT); } };
const killBug = (sim: Sim, b: Bit) => { sim.bugs = [{ ...new Sim({ seed: 1 }).bugs.find((m) => m.type === 'leak')!, x: b.x + 200, y: b.y, gone: false }]; const [bug] = sim.bugs; sim.hurt(bug!, 9999, b); sim.bugs = []; sim.loot = sim.loot.filter((l) => l.kind === 'patch'); };
const patches = (sim: Sim) => sim.loot.filter((l): l is Loot & { kind: 'patch' } => l.kind === 'patch');

test('starting and uploading at once keeps nothing, with any weapon', () => {
  for (const id of WEAPON_IDS) { const b = quiet().spawn({ name: 'P', weapon: { id, skin: 'stock' } }); assert.equal(hasSupplies(suppliesOut(b)), false, id); assert.deepEqual(b.ammo, startBullets(isBase(id) ? [id] : [id, 'pistol']), id); }
});

test('what is brought goes on top of what everybody starts with, and comes back whole', () => {
  const sim = quiet(), pack: Supplies = { patches: ['smoke', 'patch'], ammo: ammo({ pistol: 20, rifle: 30 }) }, b = enter(sim, pack); assert.equal(b.ammo.pistol, suppliesOf('pistol') + 20);
  assert.deepEqual(suppliesOut(b), pack); b.weapon.loaded = 0; sim.reload(b); for (let i = 0; i < 90; i++) sim.step(DT); assert.equal(suppliesOut(b).ammo.pistol, 20 - 12, 'only what goes over the bullets it started with');
  b.ammo.pistol = 5; assert.equal(suppliesOut(b).ammo.pistol, 0); assert.deepEqual(pack.patches, ['smoke', 'patch'], 'nobody shares the list'); sim.usePatch(b, 0); assert.deepEqual([pack.patches.length, suppliesOut(b).patches], [2, ['patch']]);
});

test('the Patch of the first bug of each life is for that match, whoever ends up with it', () => {
  const sim = quiet(), b = enter(sim); killBug(sim, b); assert.equal(patches(sim).length, 1); collect(sim, b); assert.deepEqual([b.patches.filter((p) => p === 'patch').length, suppliesOut(b).patches], [1, []]);
  // One that is found or bought is its own, and using one uses the other first.
  b.patches.push('patch'); assert.deepEqual(suppliesOut(b).patches, ['patch']); b.hp = 10; sim.usePatch(b, 0); assert.deepEqual([b.patches, suppliesOut(b).patches], [['patch'], ['patch']]);
  // A friend who kills a bug and leaves, again and again.
  sim.remove(b); const boss = enter(sim); for (let i = 0; i < MAX_PATCHES; i++) { const pal = enter(sim); killBug(sim, pal); collect(sim, pal); sim.forfeit(pal); sim.remove(pal); collect(sim, boss); }
  assert.deepEqual([boss.patches.length, suppliesOut(boss)], [MAX_PATCHES, noSupplies()]);
});

test('the bullets that somebody starts with are nobody’s, but what was found or brought is worth taking', () => {
  const sim = quiet(), boss = enter(sim); for (let i = 0; i < 3; i++) { const pal = enter(sim); sim.forfeit(pal); sim.remove(pal); collect(sim, boss); } assert.ok(boss.ammo.pistol > suppliesOf('pistol')); assert.equal(suppliesOut(boss).ammo.pistol, 0);
  const rich = enter(sim, { patches: ['frost'], ammo: ammo({ pistol: 30, energy: 10 }) }); boss.ammo.pistol = 0; boss.given.ammo.pistol = 0; sim.forfeit(rich); collect(sim, boss);
  assert.deepEqual([boss.ammo.pistol, suppliesOut(boss).ammo.energy, suppliesOut(boss).patches], [27, 5, ['frost']]); assert.ok(suppliesOut(boss).ammo.pistol <= 15, 'half of what was its own');
});

test('the bullets that were given are spent before its own', () => {
  const sim = quiet(), b = enter(sim, { patches: [], ammo: ammo({ rifle: 30 }) }, 'knife'); sim.loot.push({ id: sim.id(), x: b.x, y: b.y, toX: b.x, toY: b.y, age: 1, group: 0, kind: 'ammo', ammo: 'rifle', value: 30, given: 30 }); collect(sim, b); assert.deepEqual([b.ammo.rifle, suppliesOut(b).ammo.rifle], [60, 30]);
  sim.hold(b, { id: 'rifle', skin: 'stock', loaded: 0 }); sim.reload(b); for (let i = 0; i < 150; i++) sim.step(DT); assert.deepEqual([b.ammo.rifle, suppliesOut(b).ammo.rifle], [30, 30]);
  b.weapon.loaded = 20; sim.reload(b); for (let i = 0; i < 150; i++) sim.step(DT); assert.equal(suppliesOut(b).ammo.rifle, 20, 'and then its own');
});

test('nothing is made by passing it around', () => {
  // Several people bring things, lose them, take them from each other and reload. In the end nobody can have more than what was brought and what bugs dropped.
  for (let seed = 1; seed <= 40; seed++) {
    const sim = new Sim({ seed, bugs: false }), { rng } = sim; sim.vehicles = []; let own = ammo({}), total = 0; const people: Bit[] = [];
    const add = (s: Supplies) => { for (const k of AMMO_IDS) own[k] += s.ammo[k]; total += s.patches.length; };
    for (let turn = 0; turn < 60; turn++) {
      if (people.length < 4) { const s: Supplies = rng.chance(0.4) ? { patches: rng.chance(0.5) ? ['patch'] : [], ammo: ammo({ pistol: rng.pick([0, 7, 36]), energy: rng.pick([0, 3]) }) } : noSupplies(); add(s); people.push(enter(sim, s)); }
      const b = rng.pick(people), what = rng.pick(['bug', 'die', 'reload', 'use', 'find']);
      if (what === 'bug') { killBug(sim, b); total += patches(sim).filter((l) => !l.given).length; }
      if (what === 'find') { sim.loot.push({ id: sim.id(), x: b.x, y: b.y, toX: b.x, toY: b.y, age: 1, group: 0, kind: 'ammo', ammo: 'pistol', value: 12 }); own.pistol += 12; }
      if (what === 'reload') { const mine = suppliesOut(b).ammo; b.weapon.loaded = Math.floor(rng.next() * 12); sim.reload(b); for (let i = 0; i < 70; i++) sim.step(DT); for (const k of AMMO_IDS) assert.ok(suppliesOut(b).ammo[k] <= mine[k], `reloading makes nothing its own, seed ${seed}`); }
      if (what === 'use') sim.usePatch(b, 0);
      if (what === 'die') { sim.forfeit(b); sim.remove(b); people.splice(people.indexOf(b), 1); }
      if (people.length) collect(sim, rng.pick(people)); sim.loot = [];
    }
    const out = people.map(suppliesOut); assert.ok(out.reduce((n, s) => n + s.patches.length, 0) <= total, `patches, seed ${seed}`); for (const k of AMMO_IDS) assert.ok(out.reduce((n, s) => n + s.ammo[k], 0) <= own[k], `${k}, seed ${seed}`);
  }
});

test('nobody brings more than there is, than fits or than the limit', () => {
  const all: Supplies = { patches: ['patch', 'smoke', 'frost'], ammo: ammo({ pistol: 999, shotgun: 999, rifle: 999, energy: 999, sniper: 999 }) }, full = packSupplies(all, plenty(), ['pistol'], 1e6);
  assert.deepEqual(full.patches, all.patches); for (const k of AMMO_IDS) assert.equal(full.ammo[k], AMMO[k].max - startBullets(['pistol'])[k], k);
  assert.deepEqual(packSupplies(all, noStock(), ['pistol'], 1e6), noSupplies()); assert.deepEqual(packSupplies(all, plenty(), ['pistol'], 0), noSupplies()); assert.deepEqual(packSupplies(all, plenty(), ['pistol'], -50), noSupplies());
  for (let most = 0; most <= MAX_ENTRY; most += 7) { const s = packSupplies(all, plenty(), ['knife'], most); assert.ok(suppliesPrice(s) <= most, String(most)); }
  const few = plenty(); few.patches.patch = 1; few.ammo.pistol = 5; assert.deepEqual(packSupplies({ patches: ['patch', 'patch', 'smoke'], ammo: { pistol: 9 } }, few, ['knife'], 500), { patches: ['patch', 'smoke'], ammo: ammo({ pistol: 5 }) });
});

test('the reason why one more does not go is the real one', () => {
  const few = noStock(); few.patches.patch = 2; few.patches.frost = 9; const go = (...patches: Supplies['patches']): Supplies => ({ patches, ammo: ammo({}) });
  assert.deepEqual([whyNot('patch', go('patch'), few, 500), whyNot('patch', go('patch', 'patch'), few, 500), whyNot('smoke', go(), few, 0), whyNot('patch', go('frost', 'frost', 'frost'), few, 500), whyNot('frost', go('patch'), few, 74), whyNot('frost', go('patch'), few, 75)], [null, 'none', 'none', 'full', 'price', null]);
  const all: Supplies = { patches: ['patch', 'patch'], ammo: ammo({ energy: 15 }) }, stock = plenty(); assert.deepEqual([isCutShort(all, stock, ['knife'], 110), isCutShort(all, stock, ['knife'], 109), packSupplies(all, stock, ['knife'], 109).patches.length], [false, true, 2], 'bullets are the first to stay'); assert.equal(isCutShort(all, few, ['knife'], 50), false, 'what there is none of is another matter');
});

test('whatever a browser sends is harmless', () => {
  const odd: unknown[] = [undefined, null, 5, 'patch', [], { patches: 'patch' }, { patches: [null, {}, 'constructor'] }, { patches: ['__proto__', 'raygun', 1] }, { ammo: 7 }, { ammo: [1, 2] }, { ammo: { pistol: -5, rifle: 1.5, energy: NaN, sniper: Infinity, shotgun: '9' } }, { ammo: { toString: 5, plasma: 9 } }];
  for (const o of odd) assert.deepEqual(packSupplies(o, plenty(), ['pistol'], 500), noSupplies(), JSON.stringify(o)); assert.equal(packSupplies({ patches: Array(50).fill('patch') }, plenty(), ['pistol'], 500).patches.length, MAX_PATCHES);
});

test('part of a token counts as a whole one, and two packs cost what the machine says they are worth', () => {
  for (const k of AMMO_IDS) { assert.equal(bulletsPrice(k, AMMO[k].pack * 2), AMMO[k].price); assert.equal(bulletsPrice(k, 0), 0); assert.ok(bulletsPrice(k, 1) >= 1); }
  assert.equal(entryWith(null, null, suppliesPrice({ patches: ['patch', 'frost'], ammo: ammo({ pistol: 24 }) })), MAX_ENTRY - PATCHES.patch.price - PATCHES.frost.price - AMMO.pistol.price);
});

test('buying things to keep them never makes tokens, and armour is worth its points', () => {
  const cheapest = (item: Parameters<typeof costOf>[0], bullets: AmmoId | null = null) => Math.min(...(Object.keys(SHOP.cost) as (keyof typeof SHOP.cost)[]).map((p) => costOf(item, p, 0, bullets)!));
  for (const w of WEAPON_IDS) if (isSold(w)) assert.ok(cheapest(w) > saleValue(w), w);
  for (const id of ARMOR_IDS) {
    const { points } = ARMOR[id]; assert.equal(armorPrice(id, points), ARMOR[id].price); for (let p = 1; p <= points; p++) assert.ok(armorPrice(id, p) >= armorPrice(id, p - 1)); assert.ok(armorPrice(id, 0) > 0, 'an empty piece can be charged');
    if (isSold(id)) assert.ok(cheapest(id) > armorSale(id, points), id);
    for (let p = 0; p < points; p++) assert.ok(armorSale(id, Math.min(points, p + CHARGE.points)) - armorSale(id, p) < cheapest('charge'), 'nor charging it to sell it');
  }
  // Consumables and bullets cannot be sold at all, so there is nothing to compare. What everybody can buy fits in the limit.
  for (const p of SHELVES.patches) assert.ok(cheapest(p) > 0 && PATCHES[p].price * MAX_PATCHES <= MAX_ENTRY);
});

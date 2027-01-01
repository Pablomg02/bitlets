import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, AMMO_IDS, ARMOR, ARMORY, ARMOR_IDS, MAX_ENTRY, MAX_PATCHES, MAX_STORED, MAX_STORED_PATCHES, PATCH_IDS, PATCHES, WEAPON_IDS, askedFor, billFor, boughtWorth, bulletsPrice, costOf, fullArmor, isBare, isSold, maxStoredBullets, noOutfit, noStock, outfitWorth, priceOf, readOutfit, saleValue, armorSale, whyNotBuy, type Home, type Outfit } from '../src/index.ts';

const outfit = (o: Partial<Omit<Outfit, 'ammo'>> & { ammo?: Partial<Outfit['ammo']> } = {}): Outfit => ({ ...noOutfit(), ...o, ammo: { ...noOutfit().ammo, ...o.ammo } });
const home = (o: Partial<Home> = {}): Home => ({ weapons: [], armor: [], supplies: noStock(), ...o });
const WHOLE = outfit({ weapon: 'shotgun', armor: 'light', patches: ['patch', 'patch', 'smoke'], ammo: { shotgun: 10 } });

test('the armoury asks for more than a machine and less than ordering from anywhere, and never gives back what it asks', () => {
  for (const id of [...WEAPON_IDS, ...ARMOR_IDS, ...PATCH_IDS].filter(isSold)) { const worth = priceOf(id)!, ask = askedFor(worth); assert.ok(ask > costOf(id, 'machine')! && ask <= costOf(id, 'portable')!, id); }
  for (const w of WEAPON_IDS.filter(isSold)) assert.ok(saleValue(w) <= askedFor(priceOf(w)!) / 2, w); for (const a of ARMOR_IDS.filter(isSold)) assert.ok(armorSale(a, ARMOR[a].points) <= askedFor(ARMOR[a].price) / 2, a);
  for (const k of AMMO_IDS) assert.ok(askedFor(bulletsPrice(k, AMMO[k].pack * 2)) > costOf('ammo', 'machine', 0, k)! - 1, k);
  assert.ok(ARMORY.most < MAX_ENTRY, 'what is bought never fills all that can be brought in');
});

test('only what is missing is bought, and with everything at home it costs nothing', () => {
  const bill = billFor(WHOLE, home()); assert.deepEqual([bill.cost, bill.never, bill.weapon, bill.patches.length], [askedFor(outfitWorth(WHOLE)), [], 'shotgun', 3]); assert.equal(outfitWorth(WHOLE), 90 + 45 + 25 * 2 + 40 + 15);
  const stock = noStock(); stock.patches.patch = 1; stock.ammo.shotgun = 4; const some = billFor(WHOLE, home({ weapons: ['shotgun'], supplies: stock })); assert.deepEqual([some.weapon, some.armor, some.patches, some.ammo.shotgun], [null, 'light', ['patch', 'smoke'], 6]);
  stock.patches.patch = 2; stock.patches.smoke = 1; stock.ammo.shotgun = 10; assert.deepEqual(billFor(WHOLE, home({ weapons: ['shotgun'], armor: [fullArmor('light')], supplies: stock })), { ...noOutfit(), cost: 0, never: [] });
});

test('what nobody sells is never bought, and worn armour is changed for a new one', () => {
  for (const w of WEAPON_IDS.filter((w) => priceOf(w) !== null && !isSold(w))) assert.deepEqual(billFor(outfit({ weapon: w, armor: 'heavy' }), home()), { ...noOutfit(), cost: 0, never: [w, 'heavy'] });
  const worn = (points: number) => billFor(outfit({ armor: 'medium' }), home({ armor: [{ id: 'medium', points }, fullArmor('light')] })).armor; assert.deepEqual([worn(50), worn(25), worn(24), worn(0)], [null, null, 'medium', 'medium']);
});

test('there is a limit for what was bought and is still at home, and room for so many things', () => {
  const room = { weapons: 0, armor: 0, supplies: noStock() }, bill = billFor(WHOLE, home()), worth = outfitWorth(bill); assert.equal(whyNotBuy(bill, room, 0), null); assert.equal(whyNotBuy(bill, room, ARMORY.most - worth), null); assert.equal(whyNotBuy(bill, room, ARMORY.most - worth + 1), 'armory_full');
  assert.equal(whyNotBuy(bill, { ...room, weapons: MAX_STORED }, 0), 'no_space'); assert.equal(whyNotBuy(bill, { ...room, armor: MAX_STORED }, 0), 'no_space'); const full = noStock(); full.patches.frost = MAX_STORED_PATCHES - MAX_PATCHES + 1; assert.equal(whyNotBuy(bill, { ...room, supplies: full }, 0), 'no_space');
  const shells = noStock(); shells.ammo.shotgun = maxStoredBullets('shotgun'); assert.equal(whyNotBuy({ ...billFor(outfit({ ammo: { shotgun: 10 } }), home()) }, { ...room, supplies: shells }, 0), 'no_space');
  assert.equal(boughtWorth([{ kind: 'weapon', item: 'rifle', amount: 1, bought: 1 }, { kind: 'weapon', item: 'laser', amount: 1, bought: 0 }, { kind: 'armor', item: 'medium', amount: 50, bought: 1 }, { kind: 'patch', item: 'patch', amount: 7, bought: 2 }, { kind: 'ammo', item: 'rifle', amount: 90, bought: 60 }]), 180 + 90 + 50 + 25);
});

test('whatever a browser sends, only an outfit comes out', () => {
  for (const odd of [null, undefined, 5, 'rifle', []]) assert.ok(readOutfit(odd) === null || isBare(readOutfit(odd)!), String(odd));
  assert.deepEqual(readOutfit({ weapon: 'pistol', armor: '__proto__', patches: 'patch', ammo: 7 }), noOutfit(), 'the basic weapons are always there');
  assert.deepEqual(readOutfit({ weapon: 'rifle', armor: 'light', patches: ['patch', 'raygun', 'patch', 'smoke', 'smoke'], ammo: { rifle: 1e9, pistol: -4, energy: 1.5, gold: 3 }, cost: 1 }), outfit({ weapon: 'rifle', armor: 'light', patches: ['patch', 'patch'], ammo: { rifle: AMMO.rifle.max } }));
  assert.equal(Object.keys(PATCHES).length, PATCH_IDS.length);
});

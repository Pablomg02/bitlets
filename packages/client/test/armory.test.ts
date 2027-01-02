import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO_IDS, ARMORY, DEFAULT_LOOK, ENTRY_OPTIONS, MAX_ENTRY, askedFor, billFor, fullArmor, noOutfit, noStock, outfitWorth, packSupplies, readOutfit, startBullets, type Outfit, type PatchId, type Self } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import { itemName } from '../src/i18n/index.ts';
import type { Profile } from '../src/net/api.ts';
import { Armory } from '../src/ui/armory.ts';
import { Menu } from '../src/ui/menu.ts';

const real = globalThis.fetch, clock = performance.now.bind(performance); /** Time that has gone by since the last click. */ let later = 1e6; performance.now = () => clock() + later; afterEach(() => { globalThis.fetch = real; });
const outfit = (o: Partial<Omit<Outfit, 'ammo'>> & { ammo?: Partial<Outfit['ammo']> } = {}): Outfit => ({ ...noOutfit(), ...o, ammo: { ...noOutfit().ammo, ...o.ammo } });

/** A menu with no page, and a server that sells as the real one. */
function menu(tokens: number, last: Outfit | null = null) {
  let id = 0; const p = { name: 'Ada', created: 1, tokens, stored: [], storedArmor: [], storedAbilities: [], supplies: noStock(), armory: 0 } as unknown as Profile, chosen = { weapon: null as number | null, armor: null as number | null, patches: [] as PatchId[], ammo: noOutfit().ammo }, said: string[] = [], bet = { n: 0 }, /** With `lost`, the server sells and its answer does not arrive. */ net = { lost: false, there: {} as Partial<Profile> }, asked: { outfit: Outfit; cost: number; as: string }[] = [];
  const now = () => { const weapon = p.stored.find((s) => s.id === chosen.weapon) ?? null, armor = p.storedArmor.find((s) => s.id === chosen.armor) ?? null; return { weapon, armor, supplies: packSupplies({ patches: chosen.patches, ammo: chosen.ammo }, p.supplies, [...(weapon ? [weapon.weapon] : []), 'pistol'], MAX_ENTRY), ability: 0, base: 'pistol' as const }; };
  const a = new Armory({ profile: () => p, now, last: () => last, wear: (weapon, armor, patches, ammo) => { Object.assign(chosen, { weapon, armor, patches, ammo }); a.instead(null); }, paid: (q) => Object.assign(p, q), refused: async () => { Object.assign(p, net.there); a.settle(); }, entry: () => ({ value: bet.n, options: ENTRY_OPTIONS.map((value) => ({ value, label: `${value}`, disabled: value > p.tokens })), pick: (v) => { bet.n = v; } }), say: (t) => { if (t) said.push(t); }, redraw: () => {}, play: () => {} });
  globalThis.fetch = (async (_path: string, o: { body: string }) => {
    const r = JSON.parse(o.body) as (typeof asked)[number]; asked.push(r); const bill = billFor(readOutfit(r.outfit)!, { weapons: p.stored.map((s) => s.weapon), armor: p.storedArmor.map((s) => ({ id: s.armor, points: s.points })), supplies: p.supplies }); if (!bill.cost || bill.cost !== r.cost || r.cost > p.tokens) return { ok: false, json: async () => ({ error: 'new_price' }) };
    const supplies = structuredClone(p.supplies); for (const q of bill.patches) supplies.patches[q]++; for (const k of AMMO_IDS) supplies.ammo[k] += bill.ammo[k];
    const profile = { ...p, tokens: p.tokens - bill.cost, armory: p.armory + outfitWorth(bill), stored: bill.weapon ? [...p.stored, { id: ++id, weapon: bill.weapon, skin: 'stock', until: 0 }] : p.stored, storedArmor: bill.armor ? [...p.storedArmor, { id: ++id, armor: bill.armor, points: fullArmor(bill.armor).points }] : p.storedArmor, supplies };
    if (net.lost) { net.there = profile; throw new Error('cut'); } return { ok: true, json: async () => ({ profile }) };
  }) as unknown as typeof fetch;
  return { a, p, chosen, said, asked, bet, net, give: (weapon: 'rifle' | 'laser') => { p.stored = [...p.stored, { id: ++id, weapon, skin: 'stock', until: 0 }]; return id; } };
}

test('choosing what is not at home costs nothing, and it is all in sight before paying', () => {
  const { a, p, said, asked } = menu(500); a.toggle('weapon', 'shotgun'); a.toggle('armor', 'light'); a.add('patch'); a.add('patch'); a.bullets('shotgun', () => {}); assert.deepEqual(a.outfit(), outfit({ weapon: 'shotgun', armor: 'light', patches: ['patch', 'patch'], ammo: { shotgun: 10 } }));
  assert.equal(a.bill(p).cost, askedFor(90 + 45 + 50 + 15)); assert.deepEqual([p.tokens, asked.length, said], [500, 0, []]); assert.equal(a.unpaid(p), true, 'the window to prepare says it');
  a.bullets('shotgun', () => {}); a.toggle('weapon', 'shotgun'); a.less('patch'); assert.deepEqual(a.outfit(), outfit({ armor: 'light', patches: ['patch'] })); a.reset(); assert.deepEqual([a.outfit(), a.unpaid(p)], [noOutfit(), false]);
});

test('no more than what fits, what can be bought and what can be brought in', () => {
  const { a, p, said, chosen, give } = menu(5000); for (let i = 0; i < 5; i++) a.add('patch'); assert.equal(a.outfit().patches.length, 3); assert.deepEqual(said, [en.notice.patches_full, en.notice.patches_full]);
  a.toggle('weapon', 'rifle'); assert.equal(a.outfit().weapon, null, 'it is over the limit'); a.reset(); a.toggle('weapon', 'rifle'); assert.equal(a.wants('rifle'), true); assert.ok(outfitWorth(a.bill(p)) <= ARMORY.most);
  // One from home takes the place of the one that was going to be bought, and what no longer fits is not bought.
  a.toggle('armor', 'light'); chosen.weapon = give('laser'); a.instead('weapon'); assert.deepEqual([a.outfit().weapon, a.outfit().armor], ['laser', 'light']); a.add('patch'); assert.deepEqual(a.outfit().patches, ['patch']); a.add('frost'); assert.deepEqual(a.outfit().patches, ['patch'], `${said.at(-1)}`);
  assert.ok(!a.weapons(p).includes('raygun') && !a.weapons(p).includes('laser')); assert.deepEqual(a.weapons(p).slice(0, 2), ['smg', 'shotgun']);
});

test('the same again says its price, buys what is missing once and chooses it, and the next time there is nothing to buy', async () => {
  const last = outfit({ weapon: 'rifle', armor: 'light', patches: ['patch'] }), { a, p, chosen, asked, give } = menu(300, last); assert.deepEqual([a.again()!.cost, a.again()!.on, asked.length], [250, false, 0]); give('rifle'); assert.equal(a.again()!.cost, 70); const again = a.again()!; assert.equal(await again.press(), '');
  assert.deepEqual([p.tokens, asked.length, asked[0]!.as, a.outfit()], [230, 1, 'Ada', last]); assert.deepEqual([a.again()!.on, a.again()!.cost], [true, 0]); await again.press(); await a.again()!.press(); assert.deepEqual([p.tokens, a.outfit()], [230, last], 'the second click of a double click neither buys it again nor leaves it at home');
  later += 1000; await again.press(); assert.deepEqual([p.tokens, a.outfit()], [230, last], 'an old button sells nothing more'); later += 1000; await a.again()!.press(); assert.deepEqual([chosen.weapon, chosen.armor, chosen.patches, p.tokens], [null, null, [], 230], 'pressing again leaves it at home'); later += 1000; assert.equal(await a.again()!.press(), ''); assert.deepEqual([a.outfit(), p.tokens], [last, 230]);
});

test('the same again takes a plain one before one with a trait, and counts the trait if there is no other', async () => {
  const { a, p, chosen, give } = menu(500, outfit({ weapon: 'laser', armor: 'light' })), plain = give('laser'), good = give('laser'); p.stored = p.stored.map((s) => (s.id === good ? { ...s, trait: 'long' as const } : s)); p.storedArmor = [{ id: 90, armor: 'light', points: fullArmor('light').points }]; later += 1000;
  assert.equal(a.again()!.why, ''); await a.again()!.press(); assert.equal(chosen.weapon, plain); p.stored = p.stored.filter((s) => s.id === good); assert.ok(a.again()!.why.includes(String(MAX_ENTRY)), a.again()!.why);
});

test('the same again without tokens, or with something that nobody sells', async () => {
  const poor = menu(60, outfit({ weapon: 'rifle' })); assert.ok(poor.a.again()!.why.includes('120')); await poor.a.again()!.press(); assert.deepEqual([poor.p.tokens, poor.asked.length], [60, 0]);
  const rare = menu(500, outfit({ weapon: 'laser', armor: 'light' })), again = rare.a.again()!; assert.ok(again.never.includes(en.weapon.laser)); assert.deepEqual([again.cost, again.outfit.weapon], [45, null]); assert.equal(menu(500, outfit({ weapon: 'laser' })).a.again(), null); assert.equal(menu(500).a.again(), null);
});

test('what was paid for goes, also when the answer got lost or another tab bought it', async () => {
  const buy = (m: ReturnType<typeof menu>) => (m.a as unknown as { complete(cost: number): Promise<void> }).complete(m.a.bill(m.p).cost), want = outfit({ weapon: 'shotgun', armor: 'light', patches: ['patch', 'patch'], ammo: { shotgun: 10 } });
  const pick = ({ a }: ReturnType<typeof menu>) => { later += 1000; a.toggle('weapon', 'shotgun'); a.toggle('armor', 'light'); a.add('patch'); a.add('patch'); a.bullets('shotgun', () => {}); later += 1000; };
  const cut = menu(500); pick(cut); cut.net.lost = true; await buy(cut); assert.deepEqual([cut.p.tokens, cut.a.outfit(), cut.a.bill(cut.p).cost, cut.chosen.weapon, cut.chosen.patches], [300, want, 0, 1, ['patch', 'patch']]);
  const again = menu(500, want); again.net.lost = true; later += 1000; assert.equal(await again.a.again()!.press(), ''); assert.deepEqual([again.p.tokens, again.a.outfit(), again.a.again()!.on], [300, want, true]);
  // Another tab has bought some of it: that goes, and the rest is still to be bought.
  const two = menu(500); pick(two); two.give('shotgun'); two.p.supplies.patches.patch = 1; assert.equal(two.a.settle(), true); assert.deepEqual([two.a.outfit(), two.chosen.weapon, two.chosen.patches, two.a.bill(two.p).cost], [want, 1, ['patch'], askedFor(45 + 25 + 15)]); assert.equal(two.a.settle(), false); later += 1000; await buy(two); assert.deepEqual([two.a.outfit(), two.a.bill(two.p).cost, two.chosen.patches], [want, 0, ['patch', 'patch']]);
  // What nobody had asked for stays at home.
  const calm = menu(500); calm.give('rifle'); assert.equal(calm.a.settle(), false); assert.equal(calm.chosen.weapon, null);
});

test('the same again takes the bullets that it shows', async () => {
  const { a, p, give } = menu(500, outfit({ weapon: 'rifle', ammo: { rifle: 10 } })); give('rifle'); p.supplies.ammo.rifle = 200; later += 1000; const again = a.again()!; assert.deepEqual([again.cost, again.outfit.ammo.rifle], [0, 10]); await again.press(); assert.deepEqual([a.outfit().ammo.rifle, a.again()!.on], [10, true]);
});

test('an outfit that is too dear to buy says so, and not that something has to be used first', () => {
  const { a, p, said } = menu(5000, outfit({ weapon: 'rifle', armor: 'medium', patches: ['encrypt'] })), { why } = a.again()!; assert.ok(why.includes(String(ARMORY.most)) && why.includes(String(a.again()!.cost)), why); assert.ok(!why.includes(en.armory.full.split('.')[1]!)); a.toggle('weapon', 'rifle'); a.toggle('armor', 'medium'); assert.ok(said[0]!.startsWith(en.armory.most.split('{')[0]!));
  p.armory = 200; a.reset(); a.toggle('weapon', 'shotgun'); assert.ok(said[1]!.includes(en.armory.full.split('.')[1]!));
});

test('the button to the island says the tokens that go, and they can be changed next to it', () => {
  const { a, p, bet, give, chosen } = menu(300); chosen.weapon = give('rifle'); assert.deepEqual([a.goes(p).says, a.goes(p).shown], [en.armory.go, true]); bet.n = 100; assert.ok(a.goes(p).says.includes('100')); assert.equal(a.goes(p).bets, 100); a.goes(p).entry.pick(0); assert.equal(a.goes(p).bets, 0);
  // While something is not paid for the button is the one that pays, and nobody reads two amounts.
  bet.n = 100; a.toggle('armor', 'light'); assert.deepEqual([a.goes(p).bets, a.goes(p).shown], [0, false]); a.reset(); p.tokens = 40; bet.n = 0; assert.equal(a.goes(p).shown, false, 'with nothing to bring there is nothing to choose');
});

test('whoever comes next in this browser sees nothing of the account before', () => {
  const settings = { look: { ...DEFAULT_LOOK }, outfit: outfit({ weapon: 'rifle' }), entry: 250 }, kept = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem: (k: string, v: string) => kept.set(k, v) } });
  Menu.prototype.signedOut.call({ session: { profile: {} }, fresh: new Set(), settings, armory: { reset: () => {} } } as unknown as Menu); if (had) Object.defineProperty(globalThis, 'localStorage', had); assert.deepEqual([settings.outfit, settings.entry, JSON.parse(kept.get('bitlets')!).outfit], [null, 0, null]);
});

test('leaving says all that would be lost, and nothing of what is safe', () => {
  const self = { tokens: 0, weapon: 'rifle', skin: 'stock', back: { weapon: 'pistol', skin: 'stock', loaded: 1 }, armor: { id: 'medium', points: 9 }, abilities: ['dash', 'hook'], patches: ['patch', 'patch'], caught: [], ammo: { ...startBullets(['rifle', 'pistol']) } } as unknown as Self, carried = (o: object, me: Partial<Self> = {}) => Menu.prototype.carried.call({ stored: null, found: null, ...o } as unknown as Menu, { ...self, ...me });
  self.ammo.rifle += 20; assert.deepEqual(carried({}).slice(0, 2), [en.weapon.rifle, itemName('medium')]); assert.equal(carried({}).length, 4); assert.ok(carried({}, { tokens: 120 }).at(-1)!.startsWith('120'));
  assert.ok(!carried({ stored: { weapon: 'rifle', skin: 'stock', until: Date.now() + 1e6 } }).includes(en.weapon.rifle)); assert.deepEqual(carried({}, { weapon: 'knife', back: null, armor: null, patches: [], ammo: startBullets(['knife']) }), []);
  assert.deepEqual(carried({}, { mk: 3, back: { weapon: 'pistol', skin: 'stock', mk: 2, loaded: 1 } }).slice(0, 2), [`${en.weapon.rifle} MK3`, `${en.weapon.pistol} MK2`]);
});

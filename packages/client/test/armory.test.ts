import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO_IDS, ARMORY, MAX_ENTRY, askedFor, billFor, fullArmor, noOutfit, noStock, outfitWorth, packSupplies, readOutfit, type AmmoId, type Outfit, type PatchId } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import type { Profile } from '../src/net/api.ts';
import { Armory } from '../src/ui/armory.ts';

const real = globalThis.fetch; afterEach(() => { globalThis.fetch = real; });
const outfit = (o: Partial<Omit<Outfit, 'ammo'>> & { ammo?: Partial<Outfit['ammo']> } = {}): Outfit => ({ ...noOutfit(), ...o, ammo: { ...noOutfit().ammo, ...o.ammo } });

/** A menu with no page, and a server that sells as the real one. */
function menu(tokens: number, last: Outfit | null = null) {
  let id = 0; const p = { name: 'Ada', created: 1, tokens, stored: [], storedArmor: [], storedAbilities: [], supplies: noStock(), armory: 0 } as unknown as Profile, chosen = { weapon: null as number | null, armor: null as number | null, patches: [] as PatchId[], ammo: [] as AmmoId[] }, said: string[] = [], asked: { outfit: Outfit; cost: number; as: string }[] = [];
  const now = () => { const weapon = p.stored.find((s) => s.id === chosen.weapon) ?? null, armor = p.storedArmor.find((s) => s.id === chosen.armor) ?? null, ammo = noOutfit().ammo; for (const k of chosen.ammo) ammo[k] = 999; return { weapon, armor, supplies: packSupplies({ patches: chosen.patches, ammo }, p.supplies, [...(weapon ? [weapon.weapon] : []), 'pistol'], MAX_ENTRY), ability: 0, base: 'pistol' as const }; };
  const a = new Armory({ profile: () => p, now, last: () => last, wear: (weapon, armor, patches, ammo) => { Object.assign(chosen, { weapon, armor, patches, ammo }); a.instead(null); }, paid: (q) => Object.assign(p, q), refused: () => {}, say: (t) => { if (t) said.push(t); }, redraw: () => {}, play: () => {} });
  globalThis.fetch = (async (_path: string, o: { body: string }) => {
    const r = JSON.parse(o.body) as (typeof asked)[number]; asked.push(r); const bill = billFor(readOutfit(r.outfit)!, { weapons: p.stored.map((s) => s.weapon), armor: p.storedArmor.map((s) => ({ id: s.armor, points: s.points })), supplies: p.supplies }); if (!bill.cost || bill.cost !== r.cost || r.cost > p.tokens) return { ok: false, json: async () => ({ error: 'new_price' }) };
    const supplies = structuredClone(p.supplies); for (const q of bill.patches) supplies.patches[q]++; for (const k of AMMO_IDS) supplies.ammo[k] += bill.ammo[k];
    return { ok: true, json: async () => ({ profile: { ...p, tokens: p.tokens - bill.cost, armory: p.armory + outfitWorth(bill), stored: bill.weapon ? [...p.stored, { id: ++id, weapon: bill.weapon, skin: 'stock', until: 0 }] : p.stored, storedArmor: bill.armor ? [...p.storedArmor, { id: ++id, armor: bill.armor, points: fullArmor(bill.armor).points }] : p.storedArmor, supplies } }) };
  }) as unknown as typeof fetch;
  return { a, p, chosen, said, asked, give: (weapon: 'rifle' | 'laser') => { p.stored = [...p.stored, { id: ++id, weapon, skin: 'stock', until: 0 }]; return id; } };
}

test('choosing what is not at home costs nothing, and it is all in sight before paying', () => {
  const { a, p, said, asked } = menu(500); a.toggle('weapon', 'shotgun'); a.toggle('armor', 'light'); a.add('patch'); a.add('patch'); a.bullets('shotgun', () => {}); assert.deepEqual(a.outfit(), outfit({ weapon: 'shotgun', armor: 'light', patches: ['patch', 'patch'], ammo: { shotgun: 10 } }));
  assert.equal(a.bill(p).cost, askedFor(90 + 45 + 50 + 15)); assert.deepEqual([p.tokens, asked.length, said], [500, 0, []]); assert.equal(a.ready(), false, 'going without it is asked once'); assert.equal(a.ready(), true);
  a.bullets('shotgun', () => {}); a.toggle('weapon', 'shotgun'); a.less('patch'); assert.deepEqual(a.outfit(), outfit({ armor: 'light', patches: ['patch'] })); a.reset(); assert.deepEqual([a.outfit(), a.ready()], [noOutfit(), true]);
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
  assert.deepEqual([p.tokens, asked.length, asked[0]!.as, a.outfit()], [230, 1, 'Ada', last]); assert.deepEqual([a.again()!.on, a.again()!.cost], [true, 0]); assert.notEqual(await again.press(), '', 'an old button sells nothing more'); assert.equal(p.tokens, 230);
  await a.again()!.press(); assert.deepEqual([chosen.weapon, chosen.armor, chosen.patches, p.tokens], [null, null, [], 230], 'pressing again leaves it at home'); assert.equal(await a.again()!.press(), ''); assert.deepEqual([a.outfit(), p.tokens, asked.length], [last, 230, 2]);
});

test('the same again without tokens, or with something that nobody sells', async () => {
  const poor = menu(60, outfit({ weapon: 'rifle' })); assert.ok(poor.a.again()!.why.includes('120')); await poor.a.again()!.press(); assert.deepEqual([poor.p.tokens, poor.asked.length], [60, 0]);
  const rare = menu(500, outfit({ weapon: 'laser', armor: 'light' })), again = rare.a.again()!; assert.ok(again.never.includes(en.weapon.laser)); assert.deepEqual([again.cost, again.outfit.weapon], [45, null]); assert.equal(menu(500, outfit({ weapon: 'laser' })).a.again(), null); assert.equal(menu(500).a.again(), null);
});

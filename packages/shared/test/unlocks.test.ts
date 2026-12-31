import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITY_IDS, ABILITY_ODDS, ABILITIES, BASE_WEAPONS, CHALLENGES, DEFAULT_LOOK, FREE_COLORS, PARTS, Sim, UNLOCK_IDS, WEAPONS, canStartWith, isDone, isOpen, progress, rarityOf, statsOf, wearable, type AbilityId, type Part } from '../src/index.ts';

const all = Object.entries(PARTS).flatMap(([kind, list]) => list.map((id) => `${kind}:${id}` as Part));

test('every challenge gives something that exists, and asks for something', () => {
  for (const id of UNLOCK_IDS) { assert.ok(all.includes(id), id); assert.ok(Number.isInteger(CHALLENGES[id].goal) && CHALLENGES[id].goal > 0, id); }
});

test('someone new has enough to choose from, and the look everybody starts with is free', () => {
  assert.deepEqual(wearable(DEFAULT_LOOK), DEFAULT_LOOK);
  for (const [kind, least] of [['shape', 4], ['eyes', 2], ['hat', 3], ['weapon', 2]] as const) assert.ok(PARTS[kind].filter((id) => isOpen(`${kind}:${id}` as Part)).length >= least, kind);
  assert.equal(PARTS.weapon.filter((w) => canStartWith(w))[0], BASE_WEAPONS[0]);
});

test('a look loses only what is locked', () => {
  const look = { shape: 'toast', color: FREE_COLORS - 1, eyes: 'visor', hat: 'duck' } as const;
  assert.deepEqual(wearable(look), { ...look, shape: DEFAULT_LOOK.shape, eyes: DEFAULT_LOOK.eyes, hat: 'none' });
  assert.deepEqual(wearable(look, new Set(['hat:duck'])), { ...look, shape: DEFAULT_LOOK.shape, eyes: DEFAULT_LOOK.eyes });
  assert.deepEqual(wearable(look, new Set(['hat:duck', 'eyes:visor', 'shape:toast'])), look);
});

test('only base weapons can be brought, and the katana once it is won', () => {
  assert.ok(canStartWith('knife') && !canStartWith('raygun', new Set(['weapon:raygun'])) && !canStartWith('katana') && canStartWith('katana', new Set(['weapon:katana'])));
  for (const odd of [null, 7, {}, 'constructor', '__proto__']) assert.equal(canStartWith(odd), false);
});

test('progress stops at the goal and survives strange totals', () => {
  assert.equal(progress('hat:pirate', {}), 0); assert.equal(progress('hat:pirate', { kills: 1e9 }), CHALLENGES['hat:pirate'].goal); assert.equal(progress('hat:pirate', { kills: -3 }), 0);
  const stats = statsOf({ kills: 40 }, [{ id: 'knife', kills: CHALLENGES['weapon:katana'].goal }]); assert.ok(isDone('weapon:katana', stats) && isDone('hat:pirate', stats) && !isDone('hat:duck', stats));
});

test('rarity follows the price of weapons, and the big bugs carry the legendary ones', () => {
  assert.deepEqual((['pistol', 'katana', 'shotgun', 'rifle', 'raygun'] as const).map((w) => rarityOf(w)), ['basic', 'basic', 'common', 'rare', 'ultra']);
  assert.equal(rarityOf('raygun', 'goose'), 'legendary'); assert.equal(rarityOf('raygun', 'mint'), 'ultra');
  assert.ok(WEAPONS.shotgun.price < WEAPONS.rifle.price && WEAPONS.rifle.price < WEAPONS.raygun.price);
});

test('bugs drop the rare abilities less often', () => {
  const sim = new Sim({ seed: 5, bugs: false }), seen = Object.fromEntries(ABILITY_IDS.map((a) => [a, 0])) as Record<AbilityId, number>, me = sim.spawn({ name: 'me' });
  const bug = { type: 'daemon', owner: null, x: 3000, y: 5000, tokens: 0 };
  for (let i = 0; i < 30_000; i++) { (sim as unknown as { deleteBug(b: object, by: object): void }).deleteBug({ ...bug }, me); for (const l of sim.loot) if (l.kind === 'ability') seen[l.ability]++; sim.loot = []; sim.fx = []; }
  const total = Object.values(seen).reduce((n, v) => n + v, 0), weight = ABILITY_IDS.reduce((n, a) => n + ABILITY_ODDS[ABILITIES[a].rarity], 0);
  for (const a of ABILITY_IDS) { const share = ABILITY_ODDS[ABILITIES[a].rarity] / weight; assert.ok(Math.abs(seen[a] / total - share) < 0.025, `${a}: ${seen[a]}`); }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONUS, bombPrice, bonusFor, bonusStep, newLife, wonOf, costOf, dropOnDeletion, isEntry, priceOf, uploadSeconds, SHELVES, WEAPONS } from '../src/index.ts';


test('half of what a deleted bit carried drops, never less than the minimum', () => {
  assert.equal(dropOnDeletion(400), 200);
  assert.equal(dropOnDeletion(0), 5);
});

test('uploading takes longer the more you carry', () => {
  assert.deepEqual([0, 99, 100, 540].map(uploadSeconds), [8, 8, 9, 13]);
});

test('uploading more at once adds more, in steps, and only to what was won on the island', () => {
  assert.deepEqual([0, 199, 200, 399, 400, 799, 800, 2000].map(bonusFor), [0, 0, 20, 39, 100, 199, 400, 1000]);
  assert.deepEqual([0, ...BONUS.map((b) => b.from)].map(bonusStep), [-1, ...BONUS.keys()]);
  for (let n = 1; n < 1200; n++) assert.ok(bonusFor(n) >= bonusFor(n - 1), 'winning more never adds less');
  assert.equal(wonOf(newLife(500), 500), 0, 'in and out again'); assert.equal(wonOf(newLife(500), 700), 200);
  assert.equal(wonOf({ ...newLife(500), paid: 500 }, 300), 300, 'what it brought has been spent'); assert.equal(wonOf({ ...newLife(), handed: 250.4 }, 400), 149, 'what a friend had brought');
});

test('a full team of four allies costs the boss 1500 tokens', () => {
  assert.equal([0, 1, 2, 3].reduce((sum, held) => sum + bombPrice(held), 0), 1500);
});

test('everything a machine sells has a price, and base weapons do not', () => {
  for (const item of Object.values(SHELVES).flat()) assert.ok(costOf(item, 'machine', 0, 'pistol')! > 0, item);
  assert.equal(priceOf('ammo'), null, 'bullets of no class');
  assert.equal(priceOf('pistol'), null);
  assert.equal(WEAPONS.knife.tier, 0);
});

test('only the listed amounts can be brought in', () => {
  assert.ok(isEntry(500));
  for (const bad of [1000, -100, 50, '500', NaN, null]) assert.ok(!isEntry(bad), String(bad));
});

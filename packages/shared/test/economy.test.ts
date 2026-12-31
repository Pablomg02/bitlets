import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bombPrice, costOf, dropOnDeletion, idleCost, isEntry, priceOf, uploadSeconds, SHELVES, WEAPONS } from '../src/index.ts';

const DAY = 86_400_000;

test('half of what a deleted bit carried drops, never less than the minimum', () => {
  assert.equal(dropOnDeletion(400), 200);
  assert.equal(dropOnDeletion(0), 5);
});

test('uploading takes longer the more you carry', () => {
  assert.deepEqual([0, 99, 100, 540].map(uploadSeconds), [8, 8, 9, 13]);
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

test('idle compute spares the first 1000, waits a day and stops at 30%', () => {
  assert.equal(idleCost(1000, 0, 300 * DAY), 0);
  assert.equal(idleCost(100_000, 0, 1.9 * DAY), 0);
  assert.equal(idleCost(100_000, 0, 2 * DAY), 990);
  assert.equal(idleCost(100_000, 0, 400 * DAY), 29_700);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONUS, Sim, bombPrice, bonusFor, bonusOf, bonusStep, newLife, costOf, dropOnDeletion, isEntry, priceOf, uploadSeconds, SHELVES, WEAPONS } from '../src/index.ts';
import { takeBrought } from '../src/sim/brought.ts';
import type { Bug } from '../src/sim/types.ts';


test('half of what a deleted bit carried drops, never less than the minimum', () => {
  assert.equal(dropOnDeletion(400), 200);
  assert.equal(dropOnDeletion(0), 5);
});

test('uploading takes longer the more you carry', () => {
  assert.deepEqual([0, 99, 100, 540].map(uploadSeconds), [8, 8, 9, 13]);
});

test('winning more in a life adds more when uploading, in steps, and only to what was won on the island', () => {
  assert.deepEqual([0, 199, 200, 399, 400, 600, 800, 1199, 1200, 1600, 2000, 3000].map((n) => bonusFor(n, n)), [0, 0, 20, 39, 80, 180, 320, 479, 720, 1280, 2000, 3000]);
  assert.deepEqual([0, ...BONUS.map((b) => b.from)].map(bonusStep), [-1, ...BONUS.keys()]); for (let n = 1; n < 2500; n++) assert.ok(bonusFor(n, n) >= bonusFor(n - 1, n - 1), 'winning more never adds less');
  const life = (won: number, more = {}) => ({ ...newLife(), won, ...more });
  assert.equal(bonusOf(life(0, { brought: 500 }), 500), 0, 'in and out again'); assert.equal(bonusOf(life(200, { brought: 500 }), 700), 20); assert.equal(bonusOf(life(0, { handed: 400 }), 400), 0, 'what a friend had brought');
  assert.equal(bonusOf(life(800), 400), 160, 'having spent half of it does not lower the step'); assert.equal(bonusOf(life(800, { brought: 500, paid: 500 }), 300), 120, 'nor what it brought and has spent');
});

test('the step counts what is won, alone or with somebody, and not what was brought nor what is spent', () => {
  const at = { x: 2820, y: 5060 }, sim = new Sim({ seed: 5, bugs: false }), a = sim.spawn({ name: 'a', crew: 1 }), b = sim.spawn({ name: 'b', crew: 1 }), gather = () => { for (let i = 0; i < 60; i++) sim.step(1 / 30); };
  Object.assign(a, at); Object.assign(b, { x: at.x + 60, y: at.y }); sim.drop(at.x, at.y, { kind: 'token', value: 300, bot: true }); gather();
  assert.deepEqual([a.tokens, b.tokens, a.life.won, b.life.won], [150, 150, 300, 300], 'going together does not take the step further away'); assert.equal(bonusOf(a.life, a.tokens), 15);
  sim.drop(at.x, at.y, { kind: 'token', value: 100, bot: false, brought: 100 }); gather(); assert.deepEqual([a.tokens, a.life.won], [200, 300]); assert.equal(bonusOf(a.life, a.tokens), 15, 'neither the step nor the part');
  const c = sim.spawn({ name: 'c', crew: 1 }); Object.assign(c, { x: at.x, y: at.y + 60 }); sim.drop(at.x, at.y, { kind: 'token', value: 300, bot: true }); gather(); assert.deepEqual([c.tokens, c.life.won], [100, 200], 'three do not count the whole of it');
});

test('what a bug takes and is won back does not count twice for the step', () => {
  const sim = new Sim({ seed: 5, bugs: false }), b = sim.spawn({ name: 'a' }); Object.assign(b, { x: 2820, y: 5060, tokens: 200 }); b.life.won = 200; const bug = { brought: 0 } as Bug;
  takeBrought(b, bug, 100); b.tokens -= 100; assert.equal(b.life.won, 100); sim.drop(b.x, b.y, { kind: 'token', value: 100, bot: false }); for (let i = 0; i < 60; i++) sim.step(1 / 30); assert.deepEqual([b.tokens, b.life.won], [200, 200]);
  b.life.brought = 100; takeBrought(b, bug, 100); assert.deepEqual([b.life.won, bug.brought], [150, 50], 'half of it was its own');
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

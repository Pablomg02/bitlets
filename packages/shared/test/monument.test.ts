import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILDING, FEATS, MONUMENTS, MONUMENT_IDS, SAMPLE_MONUMENT, broughtBy, crewBrings, monumentAt, builtPart, percentOf, stageOf, thingOf, timesBuilt } from '../src/index.ts';

test('monuments go round, and each time that one is finished is counted', () => {
  assert.deepEqual([0, 1, 2, 3, 7].map(monumentAt), ['rocket', 'worm', 'clock', 'rocket', 'worm']);
  for (let n = 0; n < 12; n++) { let all = 0; for (const id of MONUMENT_IDS) { const times = timesBuilt(id, n); assert.equal(times, Array.from({ length: n }, (_, k) => monumentAt(k)).filter((m) => m === id).length, `${id} ${n}`); all += times; } assert.equal(all, n); }
});

test('each one asks for its own thing, in whole numbers and never below zero', () => {
  const help = { tokens: 120.9, bugs: 7, chests: 2 }; assert.deepEqual(MONUMENT_IDS.map((id) => broughtBy(id, help)), [120, 7, 2]); assert.equal(broughtBy('rocket', { ...help, tokens: -4 }), 0); assert.equal(new Set(MONUMENT_IDS.map((id) => MONUMENTS[id].stat)).size, MONUMENT_IDS.length);
});

test('it never looks finished before it is, and takes a stage a day at least', () => {
  const { goal } = MONUMENTS.rocket; assert.equal(percentOf(builtPart('rocket', goal - 1, 99)), 99); assert.equal(percentOf(builtPart('rocket', goal, 99)), 100); assert.deepEqual([0, 1, 2, 5, 9].map((d) => percentOf(builtPart('rocket', goal * 9, d))), [0, 20, 40, 100, 100]);
  assert.deepEqual([0, 19, 20, 99, 100].map(stageOf), [0, 0, 1, 4, BUILDING.stages]); for (let p = 0; p <= 100; p++) assert.equal(percentOf(p / 100), p);
});

test('the crew alone takes some weeks, whichever it is and however it goes', () => {
  for (const id of MONUMENT_IDS) { const { goal } = MONUMENTS[id], days = (pace: number) => goal / crewBrings(id, pace, 0.5); assert.ok(days(0) < 35 && days(1) > 14, `${id}: ${days(1)} to ${days(0)}`); assert.ok(crewBrings(id, 0, 0) > 0); }
});

test('there is a small one of each for the plot, which cannot be bought', () => {
  for (const id of MONUMENT_IDS) { assert.equal(FEATS[id].gives, MONUMENTS[id].gives); assert.ok(thingOf(MONUMENTS[id].gives).given); } assert.equal(new Set(MONUMENT_IDS.map((id) => MONUMENTS[id].gives)).size, MONUMENT_IDS.length);
});

test('the example is one that could be', () => { assert.equal(SAMPLE_MONUMENT.past.length, Math.min(SAMPLE_MONUMENT.n, MONUMENT_IDS.length)); assert.ok(SAMPLE_MONUMENT.percent > 0 && SAMPLE_MONUMENT.percent < 100); });

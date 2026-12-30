import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ENTRY, POOLS, REWARDS, TIMED, activeChallenges, advance, dealt, entryWith, hasSkin, isBase, isFree, partsOf, rewardFor, rewardRarity, skinsOf, type Reward, type TimedChallenge } from '../src/index.ts';

const DAY = 86_400_000, at = (s: string) => Date.parse(`${s}Z`), ids = (now: number, span: string) => activeChallenges(now).filter((c) => c.span === span).map((c) => c.id), all = Object.values(REWARDS).flat(2);

test('there are enough challenges, and three weekly and two monthly at a time that ask for different things', () => {
  assert.ok(Object.keys(TIMED).length >= 20); assert.equal(Object.values(POOLS).flat().reduce((n, g) => n + Object.keys(g).length, 0), Object.keys(TIMED).length, 'no repeated ids');
  for (const c of Object.values(TIMED)) assert.ok(Number.isInteger(c.goal) && c.goal > 0);
  for (let d = 0; d < 800; d += 5) { const now = at('2027-01-01T12:00:00') + d * DAY, list = activeChallenges(now); assert.deepEqual([list.filter((c) => c.span === 'week').length, list.filter((c) => c.span === 'month').length], [3, 2]); for (const span of ['week', 'month']) { const stats = list.filter((c) => c.span === span).map((c) => c.stat); assert.equal(new Set(stats).size, stats.length); } }
});

test('weeks change on Mondays and months on the first, at midnight UTC', () => {
  const ends = (now: number) => activeChallenges(now).map((c) => new Date(c.ends).toISOString().slice(0, 16));
  assert.deepEqual(ends(at('2026-12-30T10:00:00')), [...Array(3).fill('2027-01-04T00:00'), ...Array(2).fill('2027-01-01T00:00')]); assert.deepEqual(ends(at('2027-01-01T00:00:00')).slice(3), Array(2).fill('2027-02-01T00:00')); assert.deepEqual(ends(at('2028-02-29T23:59:59')).slice(3), Array(2).fill('2028-03-01T00:00'));
  const monday = at('2027-01-04T00:00:00'); assert.notDeepEqual(ids(monday - 1, 'week'), ids(monday, 'week')); assert.deepEqual(ids(monday, 'week'), ids(monday + 7 * DAY - 1, 'week')); assert.deepEqual(ids(monday - 1, 'month'), ids(monday, 'month'));
  assert.deepEqual(activeChallenges(monday), activeChallenges(monday + 5), 'the same for everybody');
});

test('no challenge and no reward comes out twice in a row, and all of them come out', () => {
  let before: TimedChallenge[] = []; const seen = new Set<string>();
  for (let w = 0; w < 400; w++) { const now = activeChallenges(at('2027-01-04T00:00:00') + w * 7 * DAY).filter((c) => c.span === 'week'); now.forEach((c, i) => { assert.notEqual(c.id, before[i]?.id); assert.notEqual(c.reward, before[i]?.reward); seen.add(c.id).add(c.reward); }); before = now; }
  before = []; for (let m = 0; m < 120; m++) { const now = activeChallenges(Date.UTC(2027, m, 3)).filter((c) => c.span === 'month'); now.forEach((c, i) => { assert.notEqual(c.id, before[i]?.id); assert.notEqual(c.reward, before[i]?.reward); seen.add(c.id).add(c.reward); }); before = now; }
  for (const x of [...Object.keys(TIMED), ...all]) assert.ok(seen.has(x), x);
  for (const n of [3, 4, 5, 6]) for (let r = 0; r < 50; r++) assert.equal(new Set(Array.from({ length: n }, (_, i) => dealt(n, r * n + i, 5))).size, n, 'all once before any again');
});

test('every reward exists, can be brought into a match and is as rare as it says', () => {
  for (const r of all) { const p = partsOf(r); if (p.kind === 'ability') { assert.ok(!isFree(p.ability)); assert.ok(entryWith(null, p.ability) >= 0); } else { assert.ok(skinsOf(p.weapon).includes(p.skin), r); assert.equal(isBase(p.weapon), p.kind === 'skin', r); assert.ok(entryWith(p.weapon) >= 0 && entryWith(p.weapon) <= MAX_ENTRY); } }
  const rarities = (list: readonly Reward[]) => [...new Set(list.map(rewardRarity))]; assert.deepEqual(REWARDS.week.map(rarities), [['basic'], ['common'], ['rare']]); assert.deepEqual(REWARDS.month.map(rarities), [['ultra'], ['legendary']]);
});

test('whoever has the skin gets something else', () => {
  for (let w = 0; w < 60; w++) { const [first, second] = activeChallenges(at('2027-01-06T00:00:00') + w * 7 * DAY); assert.notEqual(first!.instead, second!.reward, 'not the same twice in a week'); assert.ok(all.includes(first!.instead!)); }
  const c = activeChallenges(at('2027-01-06T00:00:00'))[0]!; assert.match(c.reward, /^skin:/); assert.equal(rewardFor(c, new Set()), c.reward); assert.match(rewardFor(c, new Set([c.reward])), /^weapon:shotgun:/);
  assert.ok(hasSkin('pistol', 'stock', new Set()) && !hasSkin('pistol', 'mint', new Set(['pistol:mint'])) && hasSkin('pistol', 'mint', new Set(['skin:pistol:mint'])) && !hasSkin('raygun', 'mint', new Set(['skin:raygun:mint']))); for (const odd of [null, 7, {}, undefined]) assert.equal(hasSkin('knife', odd, new Set()), false);
});

test('progress adds up, except for the best haul', () => {
  assert.equal(advance('kills', 3, { kills: 2 }), 5); assert.equal(advance('kills', 3, {}), 3); assert.equal(advance('kills', 3, { kills: -4 }), 3); assert.equal(advance('best_upload', 200, { best_upload: 150 }), 200); assert.equal(advance('best_upload', 200, { best_upload: 350 }), 350);
});

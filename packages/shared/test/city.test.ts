import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY, HOUSES, SEATS, STEP, THING_IDS, WRITTEN, act, balanceOf, cityName, isWeekly, neighbourAt, newPlot, placeInCity, plotOf, read, replay, seen, thingOf, unseen, write, type Plot, type PlotAction } from '../src/index.ts';
import { DIARIES } from '../src/diaries.ts';
import { BOT_NAMES } from '../src/sim/bots.ts';

const DAY = 86_400_000, NOW = Date.UTC(2027, 0, 15), seats = [...Array(SEATS).keys()];

test('every step of every bot is one that the rules allow. If not, run `npm run neighbours`', () => {
  assert.ok(DIARIES.length >= 20);
  for (const [i, d] of DIARIES.entries()) {
    let plot = newPlot(), now = 0; for (const o of read(d)) { const r = act(plot, o, (now += STEP)); assert.notEqual(typeof r, 'string', `${i}: ${JSON.stringify(o)} ${String(r)}`); plot = (r as { plot: Plot }).plot; }
    assert.equal(plot.house, HOUSES.length - 1, `${i} gets to the biggest house`); assert.ok(balanceOf(plot).compute > 1000, String(i)); const b = balanceOf(plot); assert.ok(b.wanted <= b.power, `${i} ends with everything on`);
  }
});

test('a step is written and read back', () => {
  const steps: PlotAction[] = [{ a: 'grow' }, { a: 'put', kind: 'goose', floor: null, x: 17, y: 11, turn: 3 }, { a: 'put', kind: 'blade', floor: 5, x: 6, y: 0, turn: 0 }, { a: 'move', id: 1295, floor: null, x: 0, y: 17, turn: 1 }, { a: 'swap', id: 36, kind: 'quantum' }, { a: 'sell', id: 7 }];
  assert.deepEqual([...read(steps.map(write).join(''))], steps); assert.throws(() => [...read('?')]); assert.throws(() => write({ a: 'paint', part: 'roof', color: 'sky' })); assert.deepEqual(new Set(WRITTEN), new Set(THING_IDS.filter((k) => !isWeekly(k) && !thingOf(k).given && k !== 'workbench' && !thingOf(k).defends)), 'nothing that is always on sale is without a letter, except what a bot has no use for'); assert.ok(WRITTEN.length <= 36);
});

test('a bot never has more than it has earned, and its plot only gets better', () => {
  for (const d of DIARIES) { let before = 0; for (const t of [0, 300, 1000, 4000, 15_000, 60_000, 200_000]) { const p = replay(d, t), { compute } = balanceOf(p); assert.ok(HOUSES.slice(0, p.house + 1).reduce((n, h) => n + h.price, 0) + p.things.reduce((n, q) => n + (q.paid ?? 0), 0) <= t); assert.ok(compute >= before, `${compute} after ${before}`); before = compute; } assert.ok(replay(d, 6000).house > 0, 'nobody saves for a goose before having a house'); }
});

test('who lives where depends only on the city and the time', () => {
  for (const city of [1, 2, 40]) {
    assert.deepEqual(seats.map((s) => neighbourAt(city, s, NOW)), seats.map((s) => neighbourAt(city, s, NOW)));
    for (let d = 0; d < 400; d += 23) { const all = seats.map((s) => neighbourAt(city, s, NOW + d * DAY)); assert.equal(new Set(all.map((n) => n.name)).size, SEATS, 'nobody has the name of a neighbour'); for (const n of all) { assert.ok(BOT_NAMES.includes(n.name)); assert.ok(n.since <= NOW + d * DAY && NOW + d * DAY - n.since <= CITY.stay[1] * DAY + 1); assert.ok(n.earned >= 0 && n.earned <= CITY.stay[1] * CITY.pace[1]); } }
  }
});

test('a bot whose diary breaks the rules has what it built until then', () => {
  const good: PlotAction[] = [{ a: 'grow' }, { a: 'put', kind: 'rack', floor: 0, x: 1, y: 0, turn: 0 }], as = (l: PlotAction[]) => replay(l.map(write).join(''), 1e9), whole = as(good); assert.equal(whole.house, 1); assert.equal(whole.things.length, newPlot().things.length + 1);
  for (const bad of [{ a: 'put', kind: 'blade', floor: 9, x: 0, y: 0, turn: 0 }, { a: 'sell', id: 900 }, { a: 'put', kind: 'rack', floor: 0, x: 1, y: 0, turn: 0 }] as PlotAction[]) assert.deepEqual(as([...good, bad, { a: 'grow' }]), whole);
});

test('a bot stays for weeks, builds while it is there and then another one starts from nothing', () => {
  let moves = 0, before = neighbourAt(3, 5, NOW); for (let h = 6; h < 400 * 24; h += 6) { const n = neighbourAt(3, 5, NOW + h * 3_600_000); if (n.since === before.since) { assert.deepEqual([n.name, n.look, n.diary], [before.name, before.look, before.diary]); assert.ok(n.earned >= before.earned); } else { moves++; assert.ok(n.earned < CITY.pace[1]); assert.notEqual(n.name, before.name); } before = n; } assert.ok(moves >= 1 && moves <= 8, String(moves));
});

test('every street has somebody who is starting and somebody to look up to', () => {
  const kinds = [0, 0, 0]; for (let city = 1; city <= 40; city++) { const houses = seats.map((s) => plotOf(neighbourAt(city, s, NOW)).house); for (const h of houses) kinds[h < 2 ? 0 : h < 4 ? 1 : 2]!++; assert.ok(houses.filter((h) => h < 2).length >= 1 && houses.filter((h) => h >= 4).length >= 1, `${city}: ${houses}`); }
  for (const k of kinds) assert.ok(k / (40 * SEATS) > 0.15, String(kinds));
});

test('others see what there is, and nothing about what was paid', () => {
  const p = plotOf(neighbourAt(1, 2, NOW)), s = seen(p), text = JSON.stringify(s); for (const word of ['paid', '"at"', 'was', 'has', 'next']) assert.ok(!text.includes(word), word); assert.equal(balanceOf(unseen(s)).compute, balanceOf(p).compute); assert.equal(unseen(s).things.length, p.things.length);
});

test('seats and names of cities', () => {
  assert.deepEqual([placeInCity(0), placeInCity(3), placeInCity(4), placeInCity(SEATS - 1)], [{ row: 0, place: 0 }, { row: 0, place: 3 }, { row: 1, place: 0 }, { row: CITY.rows.length - 1, place: CITY.rows.at(-1)! - 1 }]); assert.equal(new Set(Array.from({ length: 60 }, (_, i) => cityName(i + 1))).size, 60);
});

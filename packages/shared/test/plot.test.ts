import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GIFT, HOUSES, PAINTS, PLOT, THINGS, THING_IDS, act, airOf, areaOf, balanceOf, earning, energyOf, fits, giveBack, houseArea, isLand, leftOf, newPlot, overlap, paintCost, saleOf, thingOf, tipOf, waiting, type Plot, type PlotAction, type Thing, type ThingId, type Turn } from '../src/index.ts';

const NOW = 1_800_000_000_000, LATER = NOW + PLOT.undo * 60_000;
const at = (now: number, plot: Plot, ...all: PlotAction[]) => all.reduce((s, o) => { const r = act(s.plot, o, now); assert.notEqual(typeof r, 'string', `${JSON.stringify(o)}: ${String(r)}`); const { plot: p, cost } = r as { plot: Plot; cost: number }; return { plot: p, cost: s.cost + cost }; }, { plot, cost: 0 });
const go = (plot: Plot, ...all: PlotAction[]) => at(NOW, plot, ...all), put = (kind: ThingId, x: number, y: number, floor: number | null = null): PlotAction => ({ a: 'put', kind, floor, x, y, turn: 0 }), bare = (): Plot => ({ ...newPlot(), things: [], next: 1 });
const out = (x: number, y: number, turn: Turn = 0) => ({ floor: null, x, y, turn }), inside = (floor: number, x: number) => ({ floor, x, y: 0, turn: 0 as const });

test('a new plot is right: nothing on top of anything, and its computer works', () => {
  const p = newPlot(); for (const t of p.things) assert.equal(fits(p, t.kind, t, t.id), null, `${t.kind} ${t.x},${t.y}`);
  assert.deepEqual([balanceOf(p).compute, balanceOf(p).used, balanceOf(p).power], [2, 2, PLOT.grid]); assert.equal(new Set(p.things.map((t) => t.id)).size, p.things.length);
});
test('things do not go on top of others, outside, on the way to the door or on the wrong side of the wall', () => {
  const p = newPlot(), put = (kind: 'solar' | 'rack' | 'path' | 'pond', at: object) => act(p, { a: 'put', kind, floor: null, x: 0, y: 0, turn: 0, ...at });
  assert.equal(put('solar', { x: 17, y: 10 }), 'bad_spot'); assert.equal(put('solar', { x: 8, y: 10 }), 'bad_spot'); assert.equal(put('solar', { x: 8, y: 2 }), 'taken'); assert.equal(put('solar', { x: 0, y: 4 }), 'taken'); assert.equal(put('solar', { x: 2.5, y: 6 }), 'bad_spot');
  assert.equal(put('rack', { x: 5, y: 5 }), 'bad_spot'); assert.equal(put('rack', inside(0, 0)), 'taken'); assert.equal(put('rack', inside(1, 0)), 'bad_spot'); assert.equal(put('solar', inside(0, 1)), 'bad_spot');
  assert.equal(typeof put('path', { x: 8, y: 10 }), 'object'); assert.deepEqual(areaOf('pond', { x: 1, y: 2, turn: 1 }), { x: 1, y: 2, w: 3, d: 4 });
  // Half a turn takes the same ground, and there are only four sides.
  for (const [turn, w, d] of [[0, 4, 3], [2, 4, 3], [3, 3, 4]] as const) assert.deepEqual(areaOf('pond', { x: 1, y: 2, turn }), { x: 1, y: 2, w, d }); for (const turn of [0, 1, 2, 3]) assert.equal(typeof put('pond', { x: 11, y: 8, turn }), 'object', String(turn)); for (const turn of [4, -1, 1.5, '1', null, true]) assert.equal(put('pond', { x: 11, y: 8, turn }), 'bad_spot', String(turn));
});
test('moving is free, selling later gives half, and what was there from the start gives nothing', () => {
  const { plot, cost } = go(newPlot(), { a: 'put', kind: 'solar', ...out(4, 7) }); assert.equal(cost, THINGS.solar.price); const id = plot.things.at(-1)!.id;
  assert.equal(go(plot, { a: 'move', id, ...out(5, 7) }).cost, 0, 'it is not in its own way'); assert.equal(at(LATER, plot, { a: 'sell', id }).cost, -saleOf('solar')); assert.equal(go(plot, { a: 'sell', id: 2 }).cost, 0 - 0); assert.deepEqual(plot.things.filter((t) => !isLand(t)).map((t) => t.id), [GIFT, id]); assert.equal(plot.things.find((t) => t.id === GIFT)!.kind, 'old'); assert.equal(go(plot, { a: 'sell', id: GIFT }).cost, 0 - 0, 'nor does the computer that comes with it give anything');
  assert.equal(act(plot, { a: 'sell', id: 999 }), 'no_thing'); assert.equal(act(plot, { a: 'put', kind: 'toString' as never, ...out(6, 12) }), 'no_thing');
});
test('the house grows to the biggest, keeps its servers and waits for what is in its way', () => {
  let { plot } = go(newPlot(), { a: 'put', kind: 'hedge', ...out(6, 2) }); assert.equal(act(plot, { a: 'grow' }), 'taken'); plot = go(plot, { a: 'sell', id: plot.things.at(-1)!.id }).plot;
  const all = go(plot, ...HOUSES.slice(1).map((): PlotAction => ({ a: 'grow' }))); assert.equal(all.cost, HOUSES.reduce((n, h) => n + h.price, 0)); assert.equal(act(all.plot, { a: 'grow' }), 'biggest'); assert.equal(balanceOf(all.plot).compute, 2);
  HOUSES.forEach((h, i) => { const a = houseArea(i), b = HOUSES[i - 1]; assert.ok(Number.isInteger(a.x) && a.x >= 0); if (b) { assert.ok(h.w >= b.w && h.d >= b.d); b.slots.forEach((n, f) => assert.ok(h.slots[f]! >= n, 'no server is left without a place')); } });
});
test('energy goes where it computes the most, and the rest are off without breaking', () => {
  const { plot } = go(newPlot(), { a: 'grow' }, { a: 'put', kind: 'rack', ...inside(0, 1) }), b = balanceOf(plot); assert.deepEqual([b.power, b.wanted, b.used, b.compute, [...b.on]], [PLOT.grid, 7, 5, 8, [plot.next - 1]], 'the first rack already does something');
  const more = balanceOf(go(plot, { a: 'put', kind: 'solar', ...out(4, 7) }).plot); assert.deepEqual([more.used, more.compute, more.on.size], [7, 10, 2]);
});
test('one more thing never computes less, whatever there was, if it takes no wind away', () => {
  const kinds = ['old', 'rack', 'blade', 'quantum', 'mega', 'solar', 'windmill', 'generator', 'reactor'] as const; let seed = 7; const pick = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  // Only what counts for energy: here each one is far from the rest.
  const add = (p: Plot, kind: (typeof kinds)[number]): Plot => ({ ...p, things: [...p.things, { id: p.next, kind, floor: null, x: 0, y: 100 + p.next * 10, turn: 0 }], next: p.next + 1 });
  for (let round = 0; round < 60; round++) { let p: Plot = { ...newPlot(), things: [], next: 1 }, before = balanceOf(p); for (let i = 0; i < 24; i++) {
    p = add(p, kinds[pick(kinds.length)]!); const b = balanceOf(p), on = p.things.filter((t) => b.on.has(t.id)); assert.ok(b.compute >= before.compute, `${p.things.map((t) => t.kind)}`); before = b;
    assert.equal(on.reduce((n, t) => n + thingOf(t.kind).power!, 0), b.used); assert.equal(on.reduce((n, t) => n + thingOf(t.kind).compute!, 0), b.compute); assert.ok(b.used <= b.power && b.used <= b.wanted);
  } }
  let full: Plot = { ...newPlot(), things: [], next: 1 }; for (let i = 0; i < 8; i++) full = add(full, 'quantum'); for (let i = 0; i < 5; i++) full = add(full, 'generator'); assert.equal(balanceOf(full).compute, 560); assert.ok(balanceOf(add(full, 'mega')).compute >= 560);
});
test('better servers do more with each token of room and of energy, and there is room for a megaserver at each side of the biggest house', () => {
  const s = (['old', 'rack', 'blade', 'quantum'] as const).map(thingOf); s.slice(1).forEach((b, i) => { const a = s[i]!; assert.ok(b.compute! / b.power! > a.compute! / a.power! && b.compute! > a.compute! && b.price > a.price); });
  const st = THING_IDS.map(thingOf).filter((t) => t.give); st.slice(1).forEach((b, i) => { const a = st[i]!; assert.ok(b.give! / (b.w * b.d) > a.give! / (a.w * a.d)); });
  for (const x of [0, PLOT.cells - 5]) assert.ok(!overlap({ x, y: 1, w: 5, d: 5 }, houseArea(HOUSES.length - 1)));
});
test('what waits to be collected grows for a day and never goes down', () => {
  assert.equal(waiting(0, 2, 0), 0); assert.equal(waiting(0, 2, 1e9), tipOf(2)); assert.equal(waiting(0, 2, -50), 0); assert.ok(waiting(0, 2, 3600) > 0); assert.equal(waiting(900, 2, 3600), 900, 'with fewer servers than before it stays'); 
});
test('the tip is always well below what playing gives', () => {
  // Everything there is room for: 39 of the best servers and three megaservers. Half an hour of somebody who plays well gives 825.
  const most = HOUSES.at(-1)!.slots.reduce((n, s) => n + s, 0) * THINGS.quantum.compute + 3 * THINGS.mega.compute; assert.ok(tipOf(most) < 825 * 0.62, `${tipOf(most)}`); assert.ok(tipOf(2) >= 10);
});
test('there is something to want from the first session to the end', () => {
  // What the first half hour of somebody who is still learning gives, and what each step costs next to the one before.
  assert.ok(THINGS.old.price < 300 && THINGS.solar.price < 300 && HOUSES[1]!.price < 600); HOUSES.slice(2).forEach((h, i) => assert.ok(h.price > HOUSES[i + 1]!.price));
});
test('a bigger house is always worth more than changing the racks of the one there is', () => {
  // Tokens for each unit of capacity, with energy at what it costs. This is what keeps the house growing.
  const energy = 45, places = (i: number) => HOUSES[i]!.slots.reduce((n, s) => n + s, 0), { rack, blade } = THINGS, change = (blade.price - saleOf('rack') + (blade.power - rack.power) * energy) / (blade.compute - rack.compute);
  HOUSES.slice(1).forEach((h, i) => { const more = places(i + 1) - places(i); assert.ok(more > 0); assert.ok(Math.min(...[rack, blade].map((s) => (h.price + more * (s.price + s.power * energy)) / (more * s.compute))) < change, `${h.price}`); });
});
test('all of it comes back for some minutes, and then half of what was paid, whatever it costs by then', () => {
  const { plot } = go(newPlot(), put('solar', 4, 7)), it = plot.things.at(-1)!, back = (t: Thing, now: number) => -at(now, { ...plot, things: [t] }, { a: 'sell', id: t.id }).cost; assert.deepEqual([it.paid, it.at], [THINGS.solar.price, NOW]);
  assert.deepEqual([NOW, LATER - 1, LATER, NOW + 1e12].map((now) => back(it, now)), [200, 200, 100, 100]); assert.equal(back({ ...it, paid: 50 }, LATER), 25, 'one from when it was cheaper'); assert.equal(back({ ...it, paid: 50 }, NOW), 50); assert.equal(giveBack({}, NOW), 0);
  const moved = at(LATER - 1, plot, { a: 'move', id: it.id, ...out(5, 7) }).plot.things.at(-1)!; assert.deepEqual([moved.paid, moved.at], [it.paid, NOW], 'moving it does not start again'); assert.equal(back(it, NOW - 5000), 200, 'a clock that is a little behind'); assert.equal(back(it, NOW - 1e9), 100);
});
test('what is so new that it can be given back makes no tip, nor does its energy', () => {
  const { plot } = go(newPlot(), put('solar', 4, 7), put('rack', 1, 0, 0)); assert.equal(balanceOf(plot).compute, 10); assert.equal(earning(plot, NOW), 2); assert.equal(earning(plot, LATER), 10);
  const old = at(LATER, plot, { a: 'grow' }, put('rack', 2, 0, 0), put('windmill', 11, 8)).plot; assert.equal(balanceOf(old).compute, 18); assert.equal(earning(old, LATER), 10); assert.equal(earning(old, LATER + PLOT.undo * 60_000), 18);
});
test('a windmill gives one more for each side with wind, and low things do not stop it', () => {
  const mill = (...others: PlotAction[]) => { const { plot } = go(bare(), put('windmill', 4, 10), ...others), t = plot.things[0]!; return { gives: energyOf(plot, t), air: airOf(plot, t), all: balanceOf(plot).power - PLOT.grid }; };
  assert.deepEqual(mill(), { gives: 14, air: { back: true, right: true, front: true, left: true }, all: 14 }); assert.deepEqual(mill(put('hedge', 4, 9)).air, { back: false, right: true, front: true, left: true }); assert.equal(mill(put('hedge', 4, 9), put('hedge', 5, 9)).gives, 13, 'a side counts once');
  assert.equal(mill(put('hedge', 3, 9), put('hedge', 6, 12)).gives, 14, 'corners do not count'); assert.equal(mill(put('flowers', 4, 9), put('pond', 0, 10), put('bench', 4, 12), put('path', 6, 10), put('rock', 6, 11)).gives, 14); assert.equal(mill(put('hedge', 4, 9), put('lamp', 6, 11), put('solar', 4, 12), put('tree', 3, 10)).gives, 10, 'never less than what the shop says');
  // Past the edge there is always wind, the house stops it, and a server inside is not in the garden.
  assert.equal(energyOf(go(bare(), put('windmill', 0, 16)).plot, { id: 1, kind: 'windmill', floor: null, x: 0, y: 16, turn: 0 }), 14); const by = go(bare(), put('windmill', 5, 1), put('old', 0, 0, 0)).plot; assert.deepEqual(airOf(by, by.things[0]!), { back: true, right: false, front: true, left: true });
  assert.equal(mill(put('windmill', 6, 10)).all, 26, 'two of them, side by side');
});
test('no way of putting windmills is the best for everything', () => {
  // As many as fit next to the biggest house, together, in rows or apart: the more energy a garden gives, the more each unit costs.
  const fill = (dx: number, dy: number) => { let p: Plot = { ...bare(), house: HOUSES.length - 1 }; for (let y = 0; y < PLOT.cells; y += dy) for (const from of [0, 10]) for (let x = from; x < from + 7; x += dx) { const r = act(p, put('windmill', x, y), NOW); if (typeof r !== 'string') p = r.plot; } const all = balanceOf(p).power - PLOT.grid; return { all, each: (p.things.length * THINGS.windmill.price) / all }; };
  const [together, rows, apart] = [fill(2, 2), fill(2, 3), fill(3, 3)]; assert.ok(together.all > rows.all && rows.all > apart.all); assert.ok(together.each > rows.each && rows.each > apart.each); assert.ok(THINGS.solar.price / THINGS.solar.give < together.each, 'and solar panels are not dearer');
});
test('trees and rocks can come back', () => {
  const cleared = go(newPlot(), { a: 'sell', id: 2 }), again = go(cleared.plot, put('tree', 1, 1)); assert.equal(cleared.cost, 0 - 0); assert.equal(again.cost, THINGS.tree.price); assert.ok(THINGS.tree.price <= 50 && THINGS.rock.price <= 50); assert.ok(!isLand(again.plot.things.at(-1)!)); assert.equal(at(LATER, again.plot, { a: 'sell', id: again.plot.next - 1 }).cost, -THINGS.tree.price / 2);
});
test('paths have a limit of their own, and servers only that of the house', () => {
  const many = (kind: ThingId, n: number): Thing[] => Array.from({ length: n }, (_, i) => ({ id: 1000 + i, kind, floor: null, x: 0, y: 0, turn: 0 })), p = (...things: Thing[][]): Plot => ({ ...bare(), things: things.flat(), next: 5000 });
  assert.deepEqual([leftOf(newPlot(), 'hedge'), leftOf(newPlot(), 'path'), leftOf(newPlot(), 'rack')], [PLOT.most - 19, PLOT.flat, 1]); const paths = p(many('path', PLOT.flat - 1)); assert.equal(leftOf(paths, 'path'), 1); assert.equal(leftOf(paths, 'hedge'), PLOT.most);
  const full = go(paths, put('path', 8, 10)).plot; assert.equal(act(full, put('path', 8, 11), NOW), 'plot_full'); assert.equal(typeof act(full, put('hedge', 12, 12), NOW), 'object'); const garden = p(many('hedge', PLOT.most)); assert.equal(act(garden, put('lamp', 12, 12), NOW), 'plot_full'); assert.equal(typeof act(garden, put('path', 12, 12), NOW), 'object'); assert.equal(typeof act(garden, put('rack', 0, 0, 0), NOW), 'object');
});
test('the house has colours: some free, and the rest bought once', () => {
  for (const part of ['roof', 'walls'] as const) { const prices = Object.values(PAINTS[part]) as number[]; assert.equal(prices.length, 8); assert.equal(prices.filter((n) => !n).length, 3); assert.equal(PAINTS[part][newPlot().paint[part] as never], 0); }
  const lemon: PlotAction = { a: 'paint', part: 'roof', color: 'lemon' }, one = go(newPlot(), lemon); assert.equal(one.cost, PAINTS.roof.lemon); assert.deepEqual(one.plot.paint, { roof: 'lemon', walls: 'sky', has: ['roof:lemon'] }); assert.deepEqual(newPlot().paint.has, [], 'nobody else gets it');
  const back = go(one.plot, { a: 'paint', part: 'roof', color: 'coral' }, lemon, lemon); assert.equal(back.cost, 0, 'it is there for ever'); assert.deepEqual(back.plot.paint, one.plot.paint); assert.equal(paintCost(one.plot, 'walls', 'lemon'), PAINTS.walls.lemon, 'the same name on the walls is another one');
  for (const [part, color] of [['roof', 'peach'], ['roof', '__proto__'], ['roof', 'toString'], ['walls', '#ffffff'], ['walls', 7]] as const) assert.equal(act(newPlot(), { a: 'paint', part, color: color as never }, NOW), 'no_thing', String(color));
});

test('one server takes the place of another for the difference, and during ten minutes everything can be as it was', () => {
  const T = 1_800_000_000_000, MIN = 60_000, one = (p: Plot, o: PlotAction, now: number) => { const r = act(p, o, now); assert.notEqual(typeof r, 'string', String(r)); return r as { plot: Plot; cost: number }; };
  const rack = one(newPlot(), { a: 'put', kind: 'rack', ...inside(0, 1) }, T), id = rack.plot.things.at(-1)!.id, later = T + 60 * MIN, up = one(rack.plot, { a: 'swap', id, kind: 'blade' }, later), it = up.plot.things.find((t) => t.id === id)!;
  assert.equal(up.cost, THINGS.blade.price - saleOf('rack')); assert.deepEqual([it.kind, it.floor, it.x, it.paid], ['blade', 0, 1, THINGS.blade.price]);
  const back = one(up.plot, { a: 'sell', id }, later + 9 * MIN); assert.equal(back.cost, -up.cost); assert.deepEqual({ ...back.plot, past: null }, { ...rack.plot, past: null }, 'the old one is there again, as old as it was');
  assert.equal(one(up.plot, { a: 'sell', id }, later + 11 * MIN).cost, -saleOf('blade'), 'and after that it is sold like any other'); assert.equal(one(up.plot, { a: 'sell', id }, later + 11 * MIN).plot.things.some((t) => t.id === id), false);
  const gift = one(newPlot(), { a: 'swap', id: 1, kind: 'rack' }, T); assert.equal(gift.cost, THINGS.rack.price); assert.deepEqual({ ...one(gift.plot, { a: 'sell', id: 1 }, T + MIN).plot, past: null }, { ...newPlot(), past: null }, 'the first computer too');
  assert.equal(act(rack.plot, { a: 'swap', id, kind: 'rack' }, T), 'taken'); assert.equal(act(rack.plot, { a: 'swap', id, kind: 'solar' }, T), 'no_thing'); assert.equal(act(rack.plot, { a: 'swap', id: 2, kind: 'rack' }, T), 'no_thing');
});

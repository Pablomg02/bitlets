import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GIFT, PAINTS, PLOT, Rng, THINGS, WEEKLY, act, backAt, balanceOf, earning, giveBack, leftOf, newPlot, onSale, pointsADay, saleOf, shelfAt, undoable, weekEnds, weekOf, type Plot, type PlotAction, type ThingId } from '../src/index.ts';

const MIN = 60_000, NOW = 1_800_000_000_000, LATER = NOW + PLOT.undo * MIN;
const one = (plot: Plot, o: PlotAction, now = NOW) => { const r = act(plot, o, now); assert.notEqual(typeof r, 'string', `${JSON.stringify(o)}: ${String(r)}`); return r as { plot: Plot; cost: number }; };
const go = (plot: Plot, now: number, ...all: PlotAction[]) => all.reduce((p, o) => one(p, o, now).plot, plot), put = (kind: ThingId, x: number, y: number, floor: number | null = null): PlotAction => ({ a: 'put', kind, floor, x, y, turn: 0 });
const back = (plot: Plot): PlotAction => ({ a: 'undo', n: plot.past!.n }), is = ({ house, things, paint }: Plot) => ({ house, things, paint }), last = (p: Plot) => p.things.at(-1)!;

test('each kind of change is undone for what it cost or gave, and everything is as it was', () => {
  const start = go(newPlot(), NOW - 3_600_000, put('solar', 4, 7), put('rack', 1, 0, 0)), solar = start.things.at(-2)!, rack = last(start);
  const all: [PlotAction, number][] = [[put('bench', 11, 9), THINGS.bench.price], [{ a: 'sell', id: solar.id }, -saleOf('solar')], [{ a: 'sell', id: 2 }, 0], [{ a: 'sell', id: GIFT }, 0], [{ a: 'move', id: solar.id, floor: null, x: 11, y: 7, turn: 1 }, 0], [{ a: 'swap', id: rack.id, kind: 'blade' }, THINGS.blade.price - saleOf('rack')], [{ a: 'paint', part: 'roof', color: 'lemon' }, PAINTS.roof.lemon], [{ a: 'paint', part: 'walls', color: 'cream' }, 0]];
  for (const [o, cost] of all) { const r = one(start, o); assert.equal(r.cost + 0, cost); const u = one(r.plot, back(r.plot), NOW + 9 * MIN); assert.equal(u.cost, 0 - cost, JSON.stringify(o)); assert.deepEqual(is(u.plot), is(start), JSON.stringify(o)); }
  // One after another, from the last to the first.
  let plot = start; const seen = [is(start)]; for (const [o] of all.filter(([o]) => o.a !== 'move')) { plot = one(plot, o).plot; seen.push(is(plot)); } while (seen.length > 1) { assert.deepEqual(is(plot), seen.pop()); plot = one(plot, back(plot)).plot; } assert.deepEqual(is(plot), seen[0]); assert.equal(act(plot, back(plot), NOW), 'not_last', 'and then there is nothing left');
  // Bringing back the server from before is a change like the others.
  const up = one(start, { a: 'swap', id: rack.id, kind: 'blade' }).plot, down = one(up, { a: 'sell', id: rack.id }), again = one(down.plot, back(down.plot)); assert.deepEqual(is(again.plot), is(up)); assert.equal(again.cost, 0 - down.cost);
});
test('only the last one, and only for as long as all of it would come back', () => {
  const a = go(newPlot(), NOW, put('bench', 11, 9)), b = go(a, NOW + 5 * MIN, put('lamp', 11, 11)); assert.equal(act(b, back(a), NOW + 5 * MIN), 'not_last', 'the page of before the lamp'); assert.equal(act(b, { a: 'undo', n: b.past!.n + 1 }, NOW), 'not_last'); assert.equal(act(newPlot(), { a: 'undo', n: 0 }, NOW), 'not_last');
  const c = one(b, back(b), LATER).plot; assert.equal(act(c, back(c), LATER), 'not_last', 'the bench is too old by now'); assert.equal(act(b, back(b), LATER + 5 * MIN), 'not_last');
  // A number is never used again, so a page that is late does not undo something else.
  const d = go(one(a, back(a)).plot, NOW, { a: 'sell', id: 2 }); assert.equal(act(d, back(a), NOW), 'not_last');
  // What changes nothing is not something to undo.
  const same = go(a, NOW, { a: 'move', id: last(a).id, floor: null, x: 11, y: 9, turn: 0 }, { a: 'paint', part: 'roof', color: 'coral' }); assert.equal(undoable(same, NOW).length, 1);
});
test('a bigger house stays, and so does what was done before it', () => {
  const p = go(newPlot(), NOW, put('bench', 11, 9), { a: 'grow' }); assert.equal(act(p, back(p), NOW), 'not_last'); const q = go(p, NOW, put('lamp', 11, 11)), r = one(q, back(q)).plot; assert.deepEqual(is(r), is(p)); assert.equal(act(r, back(r), NOW), 'not_last'); assert.equal(one(p, { a: 'sell', id: last(p).id }).cost, -THINGS.bench.price, 'by hand all of it still comes back');
});
test('what was drawn at once goes at once, and adding to it does not make it last longer', () => {
  let p = newPlot(); for (let i = 0; i < 12; i++) p = one(p, { ...put('path', 8, 5 + i), ...(i ? { on: p.past!.n } : {}) }, NOW + i * 1000).plot; assert.equal(undoable(p, NOW).length, 1); const u = one(p, back(p), NOW + MIN); assert.equal(u.cost, -12 * THINGS.path.price); assert.deepEqual(is(u.plot), is(newPlot()));
  const late = one(p, { ...put('path', 9, 5), on: p.past!.n }, NOW + 9 * MIN).plot; assert.equal(undoable(late, NOW + 9 * MIN).length, 1); assert.equal(act(late, back(late), LATER), 'not_last', 'the first piece says when it ends');
  const other = one(go(p, NOW, { a: 'sell', id: 2 }), { ...put('path', 9, 5), on: p.past!.n }).plot; assert.equal(undoable(other, NOW).length, 3, 'nor does it go with what somebody else has done meanwhile');
  // Several things that make way for each other.
  const three = go(newPlot(), NOW, put('lamp', 11, 9)), { id } = last(three), m = one(three, { a: 'move', id, floor: null, x: 12, y: 9, turn: 0 }).plot, n = one(m, { a: 'move', id: 2, floor: null, x: 11, y: 9, turn: 0, on: m.past!.n }).plot; assert.deepEqual(is(one(n, back(n)).plot), is(three));
});
test('a full plot, and what was only on sale last week', () => {
  let p: Plot = { ...newPlot(), things: [], next: 1 }; for (let y = 5; y < 18; y++) for (let x = 0; x < 18; x++) if ((x < 8 || x > 9) && leftOf(p, 'hedge')) p = one(p, put('hedge', x, y), NOW - 3_600_000).plot; assert.equal(leftOf(p, 'hedge'), 0);
  const q = go(p, NOW, { a: 'sell', id: 1 }, put('lamp', 0, 5)); assert.equal(act(q, put('lamp', 14, 1), NOW), 'plot_full'); const r = one(q, back(q)).plot; assert.deepEqual(is(one(r, back(r)).plot), is(p));
  const ends = weekEnds(weekOf(NOW)), before = ends - MIN, id = shelfAt(before).things[2], after = ends + 2 * MIN, free = newPlot(), own = one(free, put(id, 11, 9), before - 3_600_000).plot, sold = one(own, { a: 'sell', id: last(own).id }, before); assert.ok(!onSale(id, after) && backAt(id, after) > after);
  const u = one(sold.plot, back(sold.plot), after); assert.equal(u.cost, saleOf(id), 'for what it gave, and not for nothing'); assert.deepEqual(is(u.plot), is(own)); const bought = one(free, put(id, 11, 9), before); assert.equal(one(bought.plot, back(bought.plot), after).cost, -THINGS[id].price);
});
test('what is kept to undo has an end, and the last thing is always there', () => {
  let p = newPlot(); for (let i = 0; i < PLOT.past + 50; i++) p = one(p, { a: 'move', id: 2, floor: null, x: 11 + (i % 2), y: 9, turn: 0 }).plot; assert.equal(undoable(p, NOW).length, PLOT.past); let q = newPlot(); for (let i = 0; i < PLOT.past + 50; i++) q = one(q, { a: 'move', id: 2, floor: null, x: 11 + (i % 2), y: 9, turn: 0, ...(i ? { on: q.past!.n } : {}) }).plot;
  const kept = undoable(q, NOW); assert.ok(kept.length >= 1 && kept.reduce((n, c) => n + c.parts.length, 0) <= PLOT.past); assert.equal(typeof act(q, back(q), NOW), 'object');
});
test('whatever somebody does and undoes, and however long it takes, nobody ends up with more', () => {
  const weekly = WEEKLY.flat(), kinds: ThingId[] = ['old', 'rack', 'blade', 'solar', 'windmill', 'bench', 'statue', 'path', ...weekly]; let undone = 0, done = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const rng = new Rng(seed), start = 60_000, pick = (n: number) => Math.floor(rng.next() * n); let now = weekEnds(weekOf(NOW)) - 30 * MIN, plot = newPlot(), tokens = start; const were: { n: number; tokens: number; plot: Plot }[] = [];
    for (let i = 0; i < 300; i++) {
      now += pick(4) ? pick(40_000) : pick(6 * MIN); const it = plot.things[pick(plot.things.length)], spot = { floor: null, x: pick(18), y: pick(18), turn: pick(4) as 0 }, kind = kinds[pick(kinds.length)]!, what = pick(9), on = pick(4) ? {} : { on: plot.past?.n ?? 0 };
      const o: PlotAction = what < 3 ? { a: 'undo', n: plot.past?.n ?? 0 } : what < 5 || !it ? { a: 'put', kind, ...(THINGS[kind] as { inside?: true }).inside ? { floor: 0, x: pick(4), y: 0, turn: 0 as const } : spot, ...on } : what < 6 ? { a: 'move', id: it.id, ...(it.floor === null ? spot : { floor: 0, x: pick(4), y: 0, turn: 0 as const }), ...on } : what < 7 ? { a: 'sell', id: it.id, ...on } : what < 8 ? { a: 'swap', id: plot.things.find((t) => t.floor === 0)?.id ?? 0, kind: (['old', 'rack', 'blade'] as const)[pick(3)]! } : pick(12) ? { a: 'paint', part: 'roof', color: (['coral', 'sky', 'lemon', 'lilac'] as const)[pick(4)]! } : { a: 'grow' };
      const before = { n: plot.past?.n ?? 0, tokens, plot }, r = act(plot, o, now); if (typeof r === 'string' || r.cost > tokens) continue; tokens -= r.cost; plot = r.plot; done++;
      if (o.a === 'undo') { undone++; const c = undoable(before.plot, now).at(-1)!, to = were.find((w) => w.tokens === tokens && JSON.stringify(is(w.plot)) === JSON.stringify(is(plot))); assert.ok(to, `${seed} ${i}: never was like this, ${JSON.stringify(c)}`); } were.push(before);
      // What is left of every token is in the pocket or in what selling everything gives.
      const worth = tokens + plot.things.reduce((n, t) => n + giveBack(t, now), 0); assert.ok(worth <= start, `${seed} ${i}: ${JSON.stringify(o)} leaves ${worth}`); assert.equal(new Set(plot.things.map((t) => t.id)).size, plot.things.length); assert.ok(plot.things.every((t, j) => !j || t.id > plot.things[j - 1]!.id));
    }
  }
  assert.ok(undone > 300 && done > 2000, `${undone} of ${done}`);
});
test('a server that comes back counts no sooner than if it had stayed', () => {
  const p = go(newPlot(), NOW, put('solar', 4, 7), put('rack', 1, 0, 0)), { id } = last(p), sold = one(p, { a: 'sell', id }, NOW + MIN).plot, u = one(sold, back(sold), NOW + 2 * MIN).plot; assert.equal(earning(u, NOW + 9 * MIN), 2); assert.equal(earning(u, LATER), 10); assert.equal(balanceOf(u).compute, 10);
});
test('points are what a capacity computes in a day', () => { assert.equal(pointsADay(THINGS.rack.compute), 192); assert.equal(pointsADay(0), 0); });

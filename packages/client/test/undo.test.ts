import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINTS, PLOT, THINGS, act, newPlot, saleOf, shelfAt, weekEnds, weekOf, type Plot, type PlotAction, type PlotState, type ThingId } from '@bitlets/shared';
import type { ApiError, Result } from '../src/net/api.ts';
import { isNew, look, readNotes } from '../src/plot/notes.ts';
import { attempt, balance, clearing, gainOf, propose, squeeze } from '../src/plot/place.ts';
import { PlotStore, type Keeper } from '../src/plot/store.ts';
import { trial } from '../src/plot/trial.ts';
import { undoing } from '../src/plot/undo.ts';

const NOW = 1_800_000_000_000, HOUR = 3_600_000, put = (kind: ThingId, x: number, y: number, floor: number | null = null): PlotAction => ({ a: 'put', kind, floor, x, y, turn: 0 });
const go = (plot: Plot, now: number, ...all: PlotAction[]) => all.reduce((p, o) => { const r = act(p, o, now); assert.notEqual(typeof r, 'string', `${JSON.stringify(o)}: ${String(r)}`); return (r as { plot: Plot }).plot; }, plot);
const says = (p: Plot, now = NOW) => { const u = undoing(p, now); return u && ('color' in u ? [u.does, u.color, u.cost] : [u.does, u.things.map((q) => q.kind), u.cost, u.gone]); };

test('it says what it would do before anybody presses', () => {
  const start = go(newPlot(), NOW - HOUR, put('solar', 4, 7), put('rack', 1, 0, 0)), [solar, rack] = start.things.slice(-2).map((q) => q.id) as [number, number]; assert.equal(says(newPlot()), null); assert.equal(says(start), null, 'an hour later there is nothing to undo');
  assert.deepEqual(says(go(start, NOW, put('bench', 11, 9))), ['takes', ['bench'], -THINGS.bench.price, null]); assert.deepEqual(says(go(start, NOW, { a: 'sell', id: solar })), ['brings', ['solar'], saleOf('solar'), null]); assert.deepEqual(says(go(start, NOW, { a: 'move', id: solar, floor: null, x: 11, y: 7, turn: 0 })), ['moves', ['solar'], 0, null]);
  assert.deepEqual(says(go(start, NOW, { a: 'swap', id: rack, kind: 'blade' })), ['brings', ['rack'], saleOf('rack') - THINGS.blade.price, null], 'the server from before'); assert.deepEqual(says(go(start, NOW, { a: 'paint', part: 'roof', color: 'lemon' })), ['roof', 'coral', -PAINTS.roof.lemon]); assert.equal(says(go(start, NOW, { a: 'grow' })), null);
  // After taking two things away, the second one, and then the first. Never something that was bought before.
  let p = go(start, NOW, put('statue', 11, 9), { a: 'sell', id: solar }, { a: 'sell', id: 2 }); assert.deepEqual(says(p), ['brings', ['tree'], 0, null]); p = go(p, NOW, { a: 'undo', n: undoing(p, NOW)!.n }); assert.deepEqual(says(p), ['brings', ['solar'], saleOf('solar'), null]);
  const before = weekEnds(weekOf(NOW)) - 60_000, id = shelfAt(before).things[0]!, mine = go(newPlot(), before, put(id, 11, 9)); assert.deepEqual([says(mine, before)![3], says(mine, before + 120_000)![3]], [null, id], 'it could not be bought again');
});
test('what makes room is undone at once, and it says everything that goes back', () => {
  const p = newPlot(), { actions } = clearing(p, p.things.filter((t) => [2, 3].includes(t.id)), { x: 0, y: 0, w: 5, d: 4 }); assert.ok(actions.length === 2); let q = p; for (const [i, o] of actions.entries()) q = go(q, NOW, i ? { ...o, on: q.past!.n } : o); assert.deepEqual(says(q), ['moves', ['tree', 'tree'], 0, null]); assert.deepEqual(go(q, NOW, { a: 'undo', n: 2 }).things, p.things);
});

/** A server with another tab on it. */
function far(tokens = 5000) {
  let plot = newPlot(), shown = tokens; const asked: PlotAction[] = [], state = (): Result<PlotState & { profile: any }> => ({ ok: true, value: { plot, waiting: 0, now: Date.now(), profile: { tokens } } }), no = (error: ApiError) => ({ ok: false as const, error });
  const keeper: Keeper = { load: async () => state(), collect: async () => no('offline'), build: async (o, cost) => { await new Promise((r) => setTimeout(r)); asked.push(o); const r = act(plot, o); if (typeof r === 'string') return no(r); if (r.cost !== cost) return no('new_price'); if (r.cost > tokens) return no('not_enough'); plot = r.plot; tokens -= r.cost; return state(); } };
  return { asked, store: new PlotStore(keeper, { tokens: () => shown, take: (p) => { shown = p.tokens; } }), other: (o: PlotAction) => { plot = go(plot, Date.now(), o); }, get plot() { return plot; }, get tokens() { return tokens; } };
}
const done = async (s: PlotStore) => { for (let i = 0; i < 100 && s.busy; i++) await new Promise((r) => setTimeout(r)); assert.ok(!s.busy); };
const back = (s: PlotStore) => { const u = undoing(s.plot!, s.time)!; return s.build([{ a: 'undo', n: u.n }], u.cost); };

test('a path drawn at once is one thing to undo, also before the server has heard of it', async () => {
  const f = far(), s = f.store; await s.load(); for (let i = 0; i < 6; i++) assert.ok(s.build([put('path', 8, 6 + i)], THINGS.path.price, i > 0)); assert.equal(undoing(s.plot!, s.time)!.cost, -6 * THINGS.path.price); assert.ok(back(s)); assert.deepEqual(s.plot!.things, newPlot().things); await done(s);
  assert.deepEqual(f.plot.things, newPlot().things); assert.deepEqual([s.tokens, f.tokens], [5000, 5000]); assert.equal(f.asked.length, 7); assert.equal(undoing(s.plot!, s.time), null);
});
test('if another tab has done something since, nothing is undone and one sees what is true', async () => {
  const f = far(), s = f.store, said: (ApiError | null)[] = []; await s.load(); s.build([put('lamp', 11, 9)]); await done(s); s.onChange = (e) => said.push(e); f.other({ a: 'sell', id: 2 }); assert.ok(back(s)); await done(s); assert.deepEqual(said.filter(Boolean), ['not_last']); assert.deepEqual(s.plot, f.plot); assert.ok(s.plot!.things.some((t) => t.kind === 'lamp')); assert.equal(s.tokens, 5000 - THINGS.lamp.price);
  const u = undoing(s.plot!, s.time)!; assert.ok('things' in u && u.does === 'brings' && u.things[0]!.id === 2, 'what the other tab has done'); assert.ok(back(s)); await done(s); assert.ok(back(s)); await done(s); assert.deepEqual([s.tokens, s.plot!.things], [5000, newPlot().things]);
});
test('without an account it is the same', async () => {
  const { keeper, purse } = trial(() => 0), s = new PlotStore(keeper, purse, () => 0); await s.load(); s.build([put('solar', 4, 7)]); s.build([{ a: 'paint', part: 'walls', color: 'mint' }]); assert.ok(back(s)); assert.ok(back(s)); await done(s); assert.equal(s.tokens, PLOT.trial); assert.deepEqual(s.plot!.things, newPlot().things); assert.equal(undoing(s.plot!, s.time), null);
});

test('the browser remembers what it has explained, and the week in which it saw each thing of the shelf', () => {
  for (const odd of [undefined, null, 7, 'x', [], {}, { told: 1, shelf: 'x' }, { shelf: { bench: 3, fountain: 'x', __proto__: 3 } }]) assert.deepEqual(readNotes(odd), { told: false, tried: false, folded: false, turned: false, shelf: {} });
  const notes = readNotes({ told: true }), { things, ends } = shelfAt(NOW), [id] = things; assert.ok(look(notes, things, NOW)); assert.ok(!look(notes, things, NOW), 'nothing else to write'); assert.ok(isNew(notes, id!, NOW)); assert.ok(isNew(notes, id!, ends - 1), 'all the week'); const again = readNotes(JSON.parse(JSON.stringify(notes))); assert.deepEqual(again, notes); assert.ok(!isNew(again, id!, ends), 'and not when it comes back');
});

test('the card of a server promises what the panel says after choosing it, and what there would be with enough energy', () => {
  const p = newPlot(), all = (q: Plot) => (['old', 'rack', 'blade', 'quantum', 'mega'] as const).map((k) => { const g = gainOf(q, k); return g && [g.more, g.enough]; }); assert.deepEqual(all(p).slice(0, 4), [[2, 2], [6, 8], [0, 26], [0, 70]]); assert.deepEqual(all(p)[4], [0, 400], 'with no energy it gives nothing');
  let q = go(p, NOW, { a: 'grow' }), seen = 0; const steps: PlotAction[] = [put('solar', 2, 9), put('rack', 1, 0, 0), put('windmill', 12, 9), put('rack', 2, 0, 0), put('rack', 3, 0, 0), { a: 'swap', id: 1, kind: 'rack' }];
  for (const o of [null, ...steps]) { if (o) q = go(q, NOW, o); for (const kind of ['old', 'rack', 'blade', 'quantum', 'mega'] as const) { const spot = propose(q, kind), done = spot && attempt(q, { kind }, spot, NOW), g = gainOf(q, kind); if (!done || typeof done === 'string') { assert.equal(g === null, !squeeze(q, kind)); continue; } seen++; assert.deepEqual(g, { more: balance(done.plot).compute - balance(q).compute, enough: THINGS[kind].compute - (done.swap && balance(q).on.has(done.swap.id) ? THINGS[done.swap.kind as 'old'].compute : 0) }); assert.ok(g!.more <= g!.enough); } } assert.ok(seen > 20, String(seen));
  const off = go(p, NOW, put('rack', 1, 0, 0)); assert.ok(!balance(off).on.has(1)); assert.deepEqual(gainOf(off, 'rack'), { more: 0, enough: 8 }, 'in the place of one that is off, all that it computes is more'); assert.equal(gainOf(q, 'old'), null, 'no place is left for it'); assert.equal(gainOf(q, 'rack'), null);
});

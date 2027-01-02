import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BENCH_LEVELS, NO_BENCH, TRAIT_COST, act, benchOf, newPlot, useBench, type BenchAsk, type BenchGun, type BenchState, type Plot, type PlotState, type Thing } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import type { ApiError, Result } from '../src/net/api.ts';
import { PlotStore, type Keeper } from '../src/plot/store.ts';
import { trial } from '../src/plot/trial.ts';
import { undoing } from '../src/plot/undo.ts';

/** A plot with capacity for the second level, and a bench. */
const able = (at?: number): Plot => ({ ...newPlot(), house: 3, next: 100, things: [...Array.from({ length: 12 }, (_, i): Thing => ({ id: i + 2, kind: 'blade', floor: Math.floor(i / 7) + 1, x: i % 7, y: 0, turn: 0, paid: 3000 })), { id: 90, kind: 'reactor', floor: null, x: 0, y: 14, turn: 0, paid: 12_000 }, { id: 95, kind: 'workbench', floor: null, x: 5, y: 9, turn: 0, paid: 800, ...(at ? { at } : {}) }] });

/** A server with weapons at home. With `lost`, it does what it is asked and the answer does not arrive. */
function far(guns: Record<number, BenchGun>, tokens = 1000) {
  let plot = able(), bench: BenchState = NO_BENCH; const net = { lost: false }, asked: [BenchAsk, number][] = [], no = (error: ApiError) => ({ ok: false as const, error });
  const state = (): Result<PlotState & { profile: any }> => ({ ok: true, value: { plot, now: Date.now(), bench, profile: { tokens } } });
  const keeper: Keeper = { load: async () => state(), build: async () => no('server'), bench: async (ask, cost) => {
    await new Promise((r) => setTimeout(r)); asked.push([ask, cost]); const gun = guns[ask.id]; if (!gun) return no('not_found'); const r = useBench(plot, bench, gun, ask, Date.now()); if (typeof r === 'string') return no(r); if (r.cost !== cost) return no('new_price'); if (r.cost > tokens) return no('not_enough');
    ({ plot, state: bench } = r); tokens -= r.cost; if (ask.b === 'learn') delete guns[ask.id]; else guns[ask.id] = { ...gun, trait: ask.trait }; return net.lost ? no('offline') : state();
  } };
  let shown = tokens; const store = new PlotStore(keeper, { tokens: () => shown, take: (p) => { shown = p.tokens; } }), heard: (ApiError | null)[] = []; store.onChange = (e) => heard.push(e);
  return { store, net, asked, heard, guns, left: () => tokens, rest: async () => { for (let i = 0; i < 100 && store.busy; i++) await new Promise((r) => setTimeout(r)); } };
}

test('the bench does one thing at a time, and takes the tokens once however often one presses', async () => {
  const w = far({ 1: { weapon: 'rifle', trait: 'long', safe: false }, 2: { weapon: 'smg', safe: false } }), { store } = w; await store.load(); assert.deepEqual(store.bench, NO_BENCH);
  assert.equal(store.work({ b: 'learn', id: 1 }, 0), true); assert.equal(store.working, true); assert.equal(store.work({ b: 'learn', id: 1 }, 0), false); await w.rest(); assert.deepEqual([store.bench!.traits, w.guns[1], store.working], [['long'], undefined, false]);
  const put: BenchAsk = { b: 'put', id: 2, trait: 'long' }; assert.equal(store.work(put, 5000), false, 'without tokens'); assert.equal(store.work(put, TRAIT_COST), true); assert.equal(store.tokens, 1000 - TRAIT_COST, 'at once'); assert.equal(store.work(put, TRAIT_COST), false); await w.rest(); assert.deepEqual([store.tokens, w.left(), w.asked.length, store.bench!.used !== null], [1000 - TRAIT_COST, 1000 - TRAIT_COST, 2, true]);
});
test('if the answer is lost it asks how things are, and a refusal takes nothing', async () => {
  const w = far({ 1: { weapon: 'rifle', trait: 'long', safe: false }, 2: { weapon: 'smg', trait: 'quick', safe: false } }), { store } = w; await store.load(); w.net.lost = true; store.work({ b: 'learn', id: 1 }, 0); await w.rest(); assert.deepEqual([store.bench!.traits, w.heard.at(-1)], [['long'], 'offline']);
  store.work({ b: 'learn', id: 2 }, 0); await w.rest(); assert.deepEqual([w.heard.at(-1), w.guns[2]!.trait, store.tokens], ['not_that_trait', 'quick', 1000]);
});
test('whoever has no account has no bench to ask', async () => { const { keeper, purse } = trial(), s = new PlotStore(keeper, purse); await s.load(); assert.equal(s.bench, null); assert.equal(s.work({ b: 'learn', id: 1 }, 0), false); });
test('undoing an improvement says so, and not that the bench goes', () => {
  const now = Date.now(), r = act(able(), { a: 'improve', id: 95 }, now); assert.ok(typeof r !== 'string', String(r)); const u = undoing(r.plot, now)!; assert.ok('things' in u); assert.deepEqual([u.does, u.things.map((o) => o.kind), u.cost], ['lowers', ['workbench'], -BENCH_LEVELS[1].price]); assert.equal(benchOf(r.plot)!.level, 2);
});
test('every refusal has its words in both languages', () => { for (const d of [en, es]) for (const e of ['no_bench', 'bench_waits', 'known_trait', 'not_that_trait', 'not_that_weapon', 'low_capacity', 'top_level'] as const) assert.ok(d.error[e], e); });

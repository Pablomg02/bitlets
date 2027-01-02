import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ERRANDS, ERRAND_IDS, FEATS, FEAT_IDS, NO_ERRANDS, THINGS, THING_IDS, WEEKLY, act, backAt, heed, isWeekly, newPlot, shelfAt, thingOf, type ErrandAsk, type Errands, type Plot, type PlotState, type ThingId } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import type { ApiError, Result } from '../src/net/api.ts';
import { errandCount, errandHint, errandText, whyGiven } from '../src/plot/errand.ts';
import { goalOf, isPlan } from '../src/plot/goals.ts';
import { PARTS, SHELVES, attempt, isOffered, partOf, propose, waresOf } from '../src/plot/place.ts';
import { PlotStore, type Keeper } from '../src/plot/store.ts';
import { trial } from '../src/plot/trial.ts';

const /** Past the first seconds of a week, in which the things of the last one can still be bought. */ MONDAY = Date.UTC(2027, 0, 4, 12), soon = () => new Promise((ok) => setTimeout(ok, 1)), bare = (gifts?: ThingId[]): Plot => ({ ...newPlot(), things: [], next: 1, ...(gifts ? { gifts } : {}) });

test('everything of the garden is in one part of it, and all that is always on sale goes from cheap to dear', () => {
  assert.deepEqual(new Set(PARTS.flatMap(waresOf)), new Set(SHELVES.garden)); assert.equal(PARTS.flatMap(waresOf).length, SHELVES.garden.length); assert.deepEqual(new Set(waresOf('week')), new Set(WEEKLY.flat())); assert.deepEqual(new Set(waresOf('given')), new Set<string>([...ERRAND_IDS.map((id) => ERRANDS[id].gives), ...FEAT_IDS.map((id) => FEATS[id].gives)]));
  for (const p of PARTS) { const prices = waresOf(p).map((k) => THINGS[k].price); assert.deepEqual(prices, [...prices].sort((a, b) => a - b)); } for (const k of SHELVES.garden) assert.equal(partOf(k) === 'week', isWeekly(k));
});
test('every new thing finds a place of its own on a new plot', () => { for (const k of THING_IDS.slice(THING_IDS.indexOf('fence'))) { const plot: Plot = { ...newPlot(), gifts: [k] }, spot = propose(plot, k); assert.ok(spot, k); const now = isWeekly(k) ? backAt(k, MONDAY) : MONDAY, r = attempt(plot, { kind: k }, spot, now); assert.equal(typeof r, 'object', `${k}: ${String(r)}`); } });
test('it is never told to get what is not there', () => {
  const off = WEEKLY.flat().find((k) => !shelfAt(MONDAY).things.includes(k))!; for (const k of SHELVES.garden) assert.equal(isOffered(k, MONDAY), !thingOf(k).given && (!isWeekly(k) || shelfAt(MONDAY).things.includes(k)));
  const g = goalOf(newPlot(), 50_000, off, MONDAY)!; assert.deepEqual([g.why, g.what, g.back], ['back', off, backAt(off, MONDAY)]); assert.equal(goalOf(newPlot(), 50_000, off, backAt(off, MONDAY))!.why, 'plan'); for (const id of ERRAND_IDS) assert.ok(!isPlan(ERRANDS[id].gives)); assert.ok(isPlan(off));
});
test('both languages have a name for everything and words for every errand', () => {
  for (const d of [en, es]) { for (const k of THING_IDS) assert.ok(d.plot.what[k], k); for (const id of ERRAND_IDS) { assert.ok(d.plot.errands.ask[id], id); assert.ok(d.plot.errands.hint[id], id); } for (const p of PARTS) assert.ok(d.plot.week[p]); }
  for (const id of ERRAND_IDS) for (const s of [errandText(id), errandHint(id)]) assert.ok(s && !/[{}]/.test(s), s); for (const k of THING_IDS) assert.equal(!!whyGiven(k), !!thingOf(k).given, k);
});
test('it never looks done before it is', () => { assert.equal(errandCount('pact', 0), null); const { goal } = ERRANDS.wheels; assert.notEqual(errandCount('wheels', goal - 1), errandCount('wheels', goal)); });

/** A server with an errand done. */
function house(errands: Errands, gifts?: ThingId[]) {
  let plot = bare(gifts), is = errands; const asked: string[] = [], refuse: ApiError[] = [], state = (): Result<PlotState> => ({ ok: true, value: { plot, waiting: 0, now: MONDAY, errands: is } });
  const keeper: Keeper = { load: async () => state(), collect: async () => ({ ok: false, error: 'offline' }), build: async (o) => { await soon(); asked.push(o.a); const r = act(plot, o, MONDAY); if (typeof r === 'string') return { ok: false, error: r }; plot = r.plot; return state(); }, errand: async (a: ErrandAsk) => { await soon(); asked.push(a.e); const no = refuse.shift(), r = no ?? heed(plot, is, a); if (typeof r === 'string') return { ok: false, error: r }; plot = r.plot; is = r.errands; return state(); } };
  return { s: new PlotStore(keeper, { tokens: () => 0, take: () => {} }), asked, refuse, other: (a: ErrandAsk) => { const r = heed(plot, is, a); assert.ok(typeof r !== 'string'); plot = r.plot; is = r.errands; }, get plot() { return plot; } };
}
const done = async (s: PlotStore) => { for (let i = 0; i < 50 && s.busy; i++) await soon(); assert.ok(!s.busy); }, READY: Errands = { now: 'boxes', values: { boxes: ERRANDS.boxes.goal } };
const out = { a: 'put', kind: 'planter', floor: null, x: 1, y: 7, turn: 0 } as const;
test('what the house gives shows at once and can be put down without waiting for the server', async () => {
  const f = house(READY), { s } = f; await s.load(); assert.ok(!s.build([out]), 'not before taking it'); assert.ok(s.errand({ e: 'collect', id: 'boxes' })); assert.deepEqual(s.plot!.gifts, ['planter']); assert.ok(!s.errand({ e: 'collect', id: 'boxes' }), 'not twice'); assert.ok(s.build([out], 0)); assert.ok(!s.build([{ ...out, x: 5 }])); await done(s); assert.deepEqual(f.asked, ['collect', 'put']); assert.deepEqual(s.plot, f.plot); assert.equal(s.plot!.things.length, 1); assert.deepEqual(s.errands, NO_ERRANDS);
});
test('when another tab has taken it, this one shows what is true', async () => {
  const f = house(READY), { s } = f, said: (ApiError | null)[] = []; await s.load(); s.onChange = (e) => said.push(e); f.other({ e: 'collect', id: 'boxes' }); s.errand({ e: 'collect', id: 'boxes' }); s.build([out]); await done(s); assert.deepEqual(said.filter(Boolean), ['not_yours']); assert.deepEqual(s.plot!.gifts, ['planter']); assert.equal(s.plot!.things.length, 0, 'and it is put away, not lost'); assert.ok(s.build([out])); await done(s); assert.equal(s.plot!.things.length, 1);
  f.refuse.push('offline'); s.errand({ e: 'choose', id: 'worms' }); assert.equal(s.errands!.now, 'worms'); await done(s); assert.equal(s.errands!.now, null, 'what was not done is not shown');
});
test('whoever is only trying has the shelf but no errands', async () => { const { keeper, purse } = trial(), s = new PlotStore(keeper, purse); await s.load(); assert.equal(s.errands, null); assert.ok(!s.errand({ e: 'choose', id: 'worms' })); const k = shelfAt(s.time).things[0]!, spot = propose(s.plot!, k)!; assert.ok(s.build([{ a: 'put', kind: k, ...spot }], THINGS[k].price)); });
test('lying down, a tray is never taller than the screen', async () => {
  const css = await readFile(new URL('../src/plot/plot.css', import.meta.url), 'utf8'), at = css.indexOf('/* Lying down'), block = css.slice(at, css.indexOf('\n}', at)); assert.match(block, /\.foot:has\(\.plate\) \{[^}]*grid-template-rows: minmax\(0, 1fr\)/); assert.match(block, /\.face \{[^}]*grid-auto-rows: max-content[^}]*overflow-y: auto/);
});

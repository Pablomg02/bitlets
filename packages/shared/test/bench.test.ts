import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARMOR, BENCH_LEVELS, LEARNABLE, MAX_ENTRY, NOT_AT_BENCH, NO_BENCH, PLOT, THINGS, TRAIT_COST, TRAIT_IDS, TRAIT_WORTH, WEAPON_IDS, act, balanceOf, benchOf, benchTraits, benchWait, canPut, entryWith, giveBack, gunWorth, isBase, keepBench, leftOf, levelOf, newPlot, priceOf, saleValue, traitsOf, useBench, whyNotLearn, type BenchGun, type BenchState, type Plot, type PlotAction, type Thing } from '../src/index.ts';

const HOUR = 3_600_000, NEW = PLOT.undo * 60_000, NOW = 1_800_000_000_000, PUT: PlotAction = { a: 'put', kind: 'workbench', floor: null, x: 4, y: 10, turn: 0 };
/** A plot with so many blades, and all the energy that they need. */
const able = (blades: number): Plot => ({ ...newPlot(), house: 6, next: 100, things: [...Array.from({ length: blades }, (_, i): Thing => ({ id: i + 2, kind: 'blade', floor: Math.floor(i / 7) + 1, x: i % 7, y: 0, turn: 0, paid: 3000 })), ...[0, 1].map((i): Thing => ({ id: 90 + i, kind: 'reactor', floor: null, x: i * 14, y: 14, turn: 0, paid: 12_000 }))] });
const does = (plot: Plot, o: PlotAction, now = NOW) => { const r = act(plot, o, now); assert.ok(typeof r !== 'string', `${o.a}: ${String(r)}`); return r; };
const gun = (o: Partial<BenchGun> = {}): BenchGun => ({ weapon: 'rifle', safe: false, ...o }), knows = (...traits: BenchState['traits']): BenchState => ({ traits, used: null });

test('each level costs more, asks for more and waits less, and no two cost the same', () => {
  BENCH_LEVELS.slice(1).forEach((l, i) => { const a = BENCH_LEVELS[i]!; assert.ok(l.price > a.price && l.compute > a.compute && l.hours < a.hours); }); assert.deepEqual([BENCH_LEVELS[0].hours, BENCH_LEVELS.at(-1)!.hours, BENCH_LEVELS.length, THINGS.workbench.price], [24, 6, 4, BENCH_LEVELS[0].price]);
});
test('it takes capacity to have one and to improve it, and servers that can still be given back do not count', () => {
  assert.equal(act(able(1), PUT, NOW), 'low_capacity'); let { plot, cost } = does(able(2), PUT); assert.equal(cost, BENCH_LEVELS[0].price); const { id } = benchOf(plot)!; assert.equal(levelOf(benchOf(plot)!), 1); assert.equal(act(plot, { ...PUT, x: 8, y: 16 } as PlotAction, NOW), 'plot_full', 'there is only one'); assert.equal(leftOf(plot, 'workbench'), 0);
  assert.equal(act(plot, { a: 'improve', id }, NOW), 'low_capacity'); const rich = { ...plot, things: [...plot.things, ...able(21).things.filter((t) => !plot.things.some((o) => o.id === t.id))] }; assert.ok(balanceOf(rich).compute >= BENCH_LEVELS[3].compute);
  const fresh = { ...rich, things: rich.things.map((t) => (t.kind === 'blade' && t.id > 4 ? { ...t, at: NOW } : t)) }; assert.equal(act(fresh, { a: 'improve', id }, NOW), 'low_capacity', 'buying servers, improving it and giving them back'); assert.ok(typeof act(fresh, { a: 'improve', id }, NOW + NEW) !== 'string');
  plot = rich; for (const [i, l] of BENCH_LEVELS.slice(1).entries()) { const r = does(plot, { a: 'improve', id }); assert.deepEqual([r.cost, levelOf(benchOf(r.plot)!)], [l.price, i + 2]); plot = r.plot; }
  assert.equal(benchOf(plot)!.paid, BENCH_LEVELS.reduce((n, l) => n + l.price, 0)); assert.equal(act(plot, { a: 'improve', id }, NOW), 'top_level'); assert.equal(act(plot, { a: 'improve', id: 2 }, NOW), 'no_thing'); assert.equal(levelOf(benchOf({ things: plot.things.filter((t) => t.kind !== 'blade') })!), 4, 'without the servers it stays as it is');
});
test('until it is used, buying it and improving it can be undone; afterwards it is there to stay, and sells for half', () => {
  const start = able(11), bought = does(start, PUT), { id } = benchOf(bought.plot)!, better = does(bought.plot, { a: 'improve', id }); let back = does(better.plot, { a: 'undo', n: better.plot.past!.n }); assert.deepEqual([back.cost, levelOf(benchOf(back.plot)!), benchOf(back.plot)!.paid], [-BENCH_LEVELS[1].price, 1, 800]); back = does(back.plot, { a: 'undo', n: back.plot.past!.n }); assert.deepEqual([back.cost, back.plot.things], [-800, start.things]);
  assert.equal(giveBack(benchOf(better.plot)!, NOW), 3300); const r = useBench(better.plot, knows('long'), gun(), { b: 'put', id: 1, trait: 'long' }, NOW); assert.ok(typeof r !== 'string'); const used = benchOf(r.plot)!; assert.deepEqual([used.at, used.paid, used.level, giveBack(used, NOW)], [undefined, 3300, 2, 1650]); assert.equal(act(r.plot, { a: 'undo', n: better.plot.past!.n }, NOW), 'not_last'); assert.equal(act(r.plot, { a: 'undo', n: r.plot.past!.n }, NOW), 'not_last');
  // An improvement of an old bench, and what was done with other things.
  const old = { ...better.plot, things: better.plot.things.map((t) => (t.id === id ? { ...used, level: 2 } : t)), past: { n: 9, done: [] } }, up = does(old, { a: 'improve', id }).plot; assert.deepEqual(keepBench(up).past, { n: 11, done: [] }); const path = does(old, { a: 'put', kind: 'path', floor: null, x: 9, y: 16, turn: 0 }).plot; assert.equal(keepBench(path), path, 'a path can still be undone');
  const sold = does(r.plot, { a: 'sell', id }); assert.equal(sold.cost, -1650); const again = does(sold.plot, { a: 'undo', n: sold.plot.past!.n }); assert.deepEqual([again.cost, benchOf(again.plot)], [1650, used]);
});
test('the wait is by the clock, a better bench makes it shorter, and no clock makes it longer', () => {
  const s: BenchState = { traits: ['long'], used: NOW }; assert.deepEqual([1, 2, 3, 4].map((l) => benchWait(s, l, NOW) / HOUR), [24, 16, 10, 6]); assert.deepEqual([benchWait(s, 1, NOW + 10 * HOUR), benchWait(s, 4, NOW + 10 * HOUR), benchWait(NO_BENCH, 1, NOW), benchWait(s, 1, NOW - 90 * HOUR)], [14 * HOUR, 0, 0, 24 * HOUR]);
  const { plot } = does(able(2), PUT), ask = { b: 'put', id: 1, trait: 'long' } as const; assert.equal(useBench(plot, s, gun(), ask, NOW + 24 * HOUR - 1), 'bench_waits'); const r = useBench(plot, s, gun(), ask, NOW + 24 * HOUR); assert.ok(typeof r !== 'string'); assert.deepEqual([r.cost, r.state], [TRAIT_COST, { traits: ['long'], used: NOW + 24 * HOUR }]);
  const l = useBench(plot, s, gun({ trait: 'deep' }), { b: 'learn', id: 1 }, NOW); assert.ok(typeof l !== 'string', 'learning does not wait'); assert.deepEqual([l.cost, l.state], [0, { traits: ['long', 'deep'], used: NOW }]); assert.equal(useBench(newPlot(), s, gun(), ask, NOW), 'no_bench');
});
test('what it does not do is refused before the weapon is lost', () => {
  const { plot } = does(able(2), PUT), ask = (g: BenchGun, s: BenchState, trait?: (typeof TRAIT_IDS)[number]) => useBench(plot, s, g, trait ? { b: 'put', id: 1, trait } : { b: 'learn', id: 1 }, NOW);
  for (const w of WEAPON_IDS) for (const t of benchTraits(w)) assert.ok(traitsOf(w).includes(t) && NOT_AT_BENCH[t] !== 'any' && !(NOT_AT_BENCH[t] as readonly string[] | undefined)?.includes(w)); assert.ok(!LEARNABLE.includes('quick')); assert.ok(LEARNABLE.includes('strong') && benchTraits('rifle').includes('strong') && !benchTraits('raygun').includes('strong'));
  for (const w of WEAPON_IDS) if (!isBase(w)) assert.ok(benchTraits(w).length, `${w} has nothing to choose`); assert.equal(ask(gun({ trait: 'quick' }), NO_BENCH), 'not_that_trait'); assert.ok(typeof ask(gun({ weapon: 'raygun', trait: 'long' }), NO_BENCH) !== 'string');
  assert.equal(ask(gun({ trait: 'long' }), knows('long')), 'known_trait'); assert.equal(ask(gun(), NO_BENCH), 'not_that_weapon'); assert.equal(ask(gun({ trait: 'long', safe: true }), NO_BENCH), 'not_that_weapon'); assert.equal(whyNotLearn(gun({ weapon: 'pistol' }), NO_BENCH), 'not_that_weapon');
  assert.equal(ask(gun(), knows('deep'), 'long'), 'not_that_weapon', 'one that it does not know'); assert.equal(ask(gun({ safe: true }), knows('long'), 'long'), 'not_that_weapon'); assert.equal(ask(gun({ trait: 'deep' }), knows('long'), 'long'), 'not_that_weapon'); assert.equal(ask(gun({ weapon: 'pistol' }), knows('long'), 'long'), 'not_that_weapon'); assert.equal(ask(gun({ weapon: 'raygun' }), knows('strong'), 'strong'), 'not_that_trait'); assert.equal(ask(gun(), { traits: ['quick'], used: null }, 'quick'), 'not_that_trait', 'even if it had learned it before');
  assert.deepEqual(canPut(gun({ weapon: 'raygun' }), knows(...TRAIT_IDS)), ['long', 'deep']);
});
test('a trait counts for what can be brought in, and neither sells nor changes anything else', () => {
  assert.equal(TRAIT_WORTH, ARMOR.light.price); for (const id of WEAPON_IDS) for (const trait of traitsOf(id)) { assert.equal(gunWorth({ id, trait }), priceOf(id)! + TRAIT_WORTH); assert.ok(entryWith({ id, trait }) >= 0, `${id} ${trait} goes in by itself`); }
  assert.deepEqual([entryWith('laser'), entryWith({ id: 'laser' }), entryWith({ id: 'laser', trait: 'long' }), entryWith(null)], [80, 80, 35, MAX_ENTRY]); assert.equal(saleValue('rifle'), 90);
});

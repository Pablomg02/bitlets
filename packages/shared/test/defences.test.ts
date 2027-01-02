import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFENCES, DEFENCE_IDS, MOST_DEFENCES, act, balanceOf, defencesOf, defenceLevel, giveBack, leftOf, newPlot, nextDefence, seen, thingOf, type Plot, type PlotAction, type Thing } from '../src/index.ts';

const NOW = Date.UTC(2027, 0, 6, 12), LATER = NOW + 60 * 60_000, bare = (): Plot => ({ ...newPlot(), things: [], next: 1 });
const does = (plot: Plot, o: PlotAction, now = NOW) => { const r = act(plot, o, now); assert.ok(typeof r !== 'string', `${o.a}: ${String(r)}`); return r; };
const put = (kind: 'turret' | 'mortar' | 'captcha', x: number, y: number): PlotAction => ({ a: 'put', kind, floor: null, x, y, turn: 0 });

test('every level is dearer and better than the one before, and the first one costs what the thing does', () => {
  for (const k of DEFENCE_IDS) {
    const levels = DEFENCES[k]; assert.equal(thingOf(k).price, levels[0].price); assert.equal(new Set(levels.map((l) => l.price)).size, levels.length, 'a price tells two steps apart');
    for (let i = 1; i < levels.length; i++) { const a = levels[i - 1]!, b = levels[i]!; assert.ok(b.price > a.price && b.hp > a.hp); if ('slow' in b && 'slow' in a) assert.ok(b.slow > a.slow && b.slow < 0.8 && b.radius > a.radius); if ('damage' in b && 'damage' in a) assert.ok(b.damage > a.damage && b.every < a.every && b.range > a.range); }
  }
});

test('one is improved step by step, and it gives neither capacity nor energy', () => {
  let { plot, cost } = does(bare(), put('turret', 2, 8)); assert.equal(cost, DEFENCES.turret[0].price); const { compute, power } = balanceOf(bare()); assert.deepEqual([balanceOf(plot).compute, balanceOf(plot).power], [compute, power]);
  for (const { price } of DEFENCES.turret.slice(1)) { assert.equal(nextDefence(plot.things[0]!), price); ({ plot, cost } = does(plot, { a: 'improve', id: 1 })); assert.equal(cost, price); }
  const it = plot.things[0]!; assert.equal(defenceLevel(it), DEFENCES.turret.length); assert.equal(nextDefence(it), null); assert.equal(act(plot, { a: 'improve', id: 1 }, NOW), 'top_level');
  const all = DEFENCES.turret.reduce((n, l) => n + l.price, 0); assert.equal(giveBack(it, NOW), all); assert.equal(giveBack(it, LATER), all / 2); assert.equal(act(does(bare(), { a: 'put', kind: 'hedge', floor: null, x: 2, y: 8, turn: 0 }).plot, { a: 'improve', id: 1 }, NOW), 'no_thing');
});

test('improving one that is not new any more can be undone for what it cost', () => {
  const old = does(bare(), put('mortar', 2, 8)).plot, up = does(old, { a: 'improve', id: 1 }, LATER).plot, back = does(up, { a: 'undo', n: up.past!.n }, LATER); assert.equal(back.cost, -DEFENCES.mortar[1].price); assert.equal(defenceLevel(back.plot.things[0]!), 1);
});

test('there is a limit of its own, which takes no room from decoration', () => {
  let plot = bare(); const before = leftOf(plot, 'hedge'); for (let i = 0; i < MOST_DEFENCES; i++) plot = does(plot, put('captcha', i % 7, 8 + Math.floor(i / 7))).plot; assert.equal(defencesOf(plot).length, MOST_DEFENCES);
  for (const k of DEFENCE_IDS) { assert.equal(leftOf(plot, k), 0); assert.equal(act(plot, put(k, 12, 14), NOW), 'plot_full'); } assert.equal(leftOf(plot, 'hedge'), before);
});

test('neighbours see that there is one, and not how good it is', () => { const things: Thing[] = [{ id: 1, kind: 'turret', floor: null, x: 2, y: 8, turn: 0, level: 4, paid: 9000 }]; assert.deepEqual(seen({ ...bare(), things }).things, [{ id: 1, kind: 'turret', floor: null, x: 2, y: 8, turn: 0 }]); });

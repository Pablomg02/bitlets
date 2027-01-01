/**
 * Writes what the bots of the cities build. Each one plays with its own plot as the yellow card of the page would tell it to, day after day, and spends some of what it earns on a garden of its own
 * taste. It takes a while, so it is done once: `npm run neighbours` after changing prices, houses or places. A test says when it has to be done again. The plots of the
 * bots that are in cities by then change a little: what they spend on one thing is not there for another.
 */
import { CITY, DOORWAY, PLOT, STEP, areaOf, newPlot, overlap, thingOf, type Plot, type PlotAction, type Spot, type ThingId, write } from '@bitlets/shared';
import { goalOf } from '../../packages/client/src/plot/goals.ts';
import { all, attempt, clearing, growing, propose, reserved, squeeze } from '../../packages/client/src/plot/place.ts';

type Wish = readonly [ThingId, number, number, (0 | 1 | 2 | 3)?];
const L = DOORWAY.x - 1, R = DOORWAY.x + DOORWAY.w, END = PLOT.cells - 1, each = (from: number, to: number, by = 1) => Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
/** The gardens. In the order in which they are bought, and all of them in front of the biggest house. */
const TASTES: Record<string, readonly Wish[]> = {
  avenue: [...each(9, 17, 2).flatMap((y): Wish[] => [['lamp', L, y], ['lamp', R, y]]), ...each(9, 17).flatMap((y): Wish[] => [['path', L + 1, y], ['path', R - 1, y]]), ...each(10, 16, 2).flatMap((y): Wish[] => [['flowers', L - 1, y], ['flowers', R, y]]), ['pond', 1, 13], ['pond', 13, 13]],
  flowers: [...each(11, 17, 2).flatMap((y) => each(0, 5, 2).map((x): Wish => ['flowers', x, y])), ['bench', 11, 12], ...each(11, 17, 2).flatMap((y) => each(12, 16, 2).map((x): Wish => ['flowers', x, y])), ['pond', 12, 8]],
  grove: [...each(9, 17, 2).flatMap((y) => each(y % 4 === 1 ? 0 : 1, 6, 2).map((x): Wish => ['sapling', x, y])), ['bench', 11, 14], ['bench', 13, 14], ...each(9, 13, 2).flatMap((y) => each(11, 17, 2).map((x): Wish => ['sapling', x, y]))],
  beach: [['pond', 1, 13], ['parasol', 5, 11], ['parasol', 1, 10], ['bench', 3, 12], ['pond', 13, 13], ['parasol', 11, 11], ['parasol', 15, 10], ['parasol', 5, 15], ['parasol', 11, 15]],
  hedges: [...each(0, 6).map((x): Wish => ['hedge', x, END]), ...each(11, END).map((x): Wish => ['hedge', x, END]), ...each(9, 16).flatMap((y): Wish[] => [['hedge', 0, y], ['hedge', END, y]]), ['flowers', 2, 15], ['flowers', 4, 15], ['flowers', 12, 15], ['flowers', 14, 15], ['goose', 3, 12]],
  lights: [['gem', 5, 13], ['gem', 11, 13], ...each(0, 6, 2).flatMap((x): Wish[] => [['lamp', x, 16], ['lamp', END - x, 16]]), ['gem', 2, 10], ['gem', 14, 10], ...each(9, 17).flatMap((y): Wish[] => [['path', L + 1, y], ['path', R - 1, y]])],
  terrace: [...each(12, 16).flatMap((y) => each(1, 6).map((x): Wish => ['path', x, y])), ['parasol', 1, 13], ['parasol', 4, 13], ['parasol', 1, 15], ['lamp', 0, 12], ['lamp', 6, 16], ['bench', 4, 16], ['flowers', 11, 16], ['flowers', 13, 16], ['flowers', 15, 16]],
  tidy: [...each(10, 16, 3).flatMap((y): Wish[] => [['hedge', L, y], ['hedge', R, y]]), ['bench', 5, 16], ['bench', 11, 16], ['lamp', L, 17], ['lamp', R, 17]],
  water: [['pond', 2, 14], ['pond', 12, 14], ['bench', 3, 13], ['bench', 13, 13], ['pond', 2, 9], ['pond', 12, 9], ['sapling', 1, 17], ['sapling', 16, 17]],
  gold: [['goose', L - 1, 14], ['goose', R, 14], ['flowers', L - 1, 16], ['flowers', R, 16], ['lamp', L - 2, 17], ['lamp', R + 2, 17], ['gem', 2, 13], ['gem', 14, 13]],
};
/** What each one goes on with once its garden is as it wanted, among what is always on sale. */
const fences = (...rows: (readonly [number, number])[]) => rows.flatMap(([from, to]) => each(from, to).map((x): Wish => ['fence', x, END]));
const LATER: Record<keyof typeof TASTES, readonly Wish[]> = {
  avenue: [['bulbs', 1, 11], ['bulbs', 13, 11], ...fences([0, 5], [12, END])], flowers: [['vegetables', 0, 8], ['vegetables', 2, 8], ['vegetables', 4, 8]], grove: [['vegetables', 12, 16], ['vegetables', 14, 16], ['bulbs', 1, 8]], beach: [['bulbs', 1, 17], ['bulbs', 13, 17]], hedges: [['bulbs', 12, 13], ['vegetables', 1, 9], ['statue', 13, 11]],
  lights: [['bulbs', 1, 12], ['bulbs', 13, 12], ['bulbs', 2, 17], ['bulbs', 12, 17]], terrace: [['bulbs', 1, 11], ['vegetables', 12, 13], ['vegetables', 14, 13], ['vegetables', 16, 13]], tidy: [...fences([0, 6], [11, END]), ['vegetables', 1, 13], ['vegetables', 15, 13]], water: [['statue', 0, 12], ['vegetables', 16, 7]], gold: [['statue', 4, 11], ['bulbs', 13, 16]],
};
/** What is earned each time that it comes in, and in all: more than any bot of a city gets to. */
const WAGE = 250, MOST = CITY.stay[1] * CITY.pace[1];

function diary(taste: readonly Wish[], share: number, mirrored: boolean): string {
  const steps: string[] = [], wishes = [...taste]; let plot: Plot = newPlot(), purse = 0, now = 0, built = 0, treats = 0;
  /** All of them or none. They are played at the pace in which `replay` will. */
  const done = (list: readonly PlotAction[]) => { let p = plot, left = purse, t = now; for (const o of list) { const r = all(p, [o], (t += STEP)); if (typeof r === 'string' || r.cost > left) return false; p = r.plot; left -= r.cost; } plot = p; purse = left; now = t; steps.push(...list.map(write)); return true; };
  const side = ([kind, x, y, turn = 0]: Wish): Spot => { const w = areaOf(kind, { x: 0, y: 0, turn }).w; return { floor: null, x: mirrored ? PLOT.cells - x - w : x, y, turn }; };
  const free = (o: Spot, kind: ThingId) => { const { things } = plot, a = areaOf(kind, o), way = things.filter((t) => t.floor === null && overlap(areaOf(t.kind, t), a)); return way.every((t) => t.paid === undefined) ? way : null; };
  for (let earned = 0; earned < MOST; earned += WAGE) {
    purse += WAGE;
    for (let i = 0; i < 40; i++) {
      const wish = wishes[0];
      // Nobody saves for a golden goose before having a house.
      if (wish && treats + thingOf(wish[0]).price <= built * share) {
        const [kind] = wish, { price } = thingOf(kind), spot = side(wish), way = free(spot, kind), r = reserved(plot);
        if (!way || (r && overlap(areaOf(kind, spot), r))) { wishes.shift(); continue; }
        if (price > purse) break; if (done([...way.map((t): PlotAction => ({ a: 'sell', id: t.id })), { a: 'put', kind, ...spot }])) treats += price; wishes.shift(); continue;
      }
      const g = goalOf(plot, purse, null, now + STEP); if (!g || g.why === 'nice' || g.price > purse) break; const before = purse;
      if (g.what === 'house') { const q = growing(plot); if (!done([...q.actions, ...q.rest.map((t): PlotAction => ({ a: 'sell', id: t.id })), { a: 'grow' }])) break; }
      else {
        let spot = propose(plot, g.what, reserved(plot)); const first: PlotAction[] = [];
        if (!spot) { const s = squeeze(plot, g.what); if (!s) break; const c = clearing(plot, s.things, areaOf(g.what, s.spot)); first.push(...c.actions, ...c.rest.map((t): PlotAction => ({ a: 'sell', id: t.id }))); spot = s.spot; if (!done(first)) break; }
        const d = attempt(plot, { kind: g.what }, spot, now + STEP); if (typeof d === 'string' || !done(d.actions)) break;
      }
      built += Math.max(0, before - purse);
    }
  }
  return steps.join('');
}
/** One for each kind of neighbour: every garden twice, the other way round and with more or less care. */
export const NEIGHBOURS = Object.entries(TASTES).map(([name, t]) => [...t, ...LATER[name]!]).flatMap((t, i) => [() => diary(t, 0.22, i % 2 === 1), () => diary(t, 0.45, i % 2 === 0)]);

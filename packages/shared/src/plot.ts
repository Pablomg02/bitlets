/**
 * The plot of each player: a house, servers, what gives them energy and decoration. Pure functions: the page uses them to show what would happen and the server to decide it. Every number of it is
 * here. How long each step takes is in docs/design.md.
 */
import { BENCH_LEVELS, benchLevel, type BenchState } from './bench.ts';
import { DEFENCES, MOST_DEFENCES, isDefence, nextDefence } from './defences.ts';
import type { Errands } from './errands.ts';
import { onSale } from './shelf.ts';
import type { WaveState } from './waves.ts';

/** Cells along each side, each a metre wide. It never gets smaller: people would have to move what they have built. The street is in front, after the last row. */
export const PLOT = { cells: 18, /** Things outside, without what one walks over. Servers have the places of the house. */ most: 160, /** And of those, paths. */ flat: 200, /** What selling gives back of what was paid, and for how many minutes it gives all of it. */ sale: 0.5, undo: 10, /** Pieces of what one has done that are kept to undo it, and how many one change can have, such as a path drawn at once. Neither is ever reached by hand in those minutes. */ past: 300, /** Energy that comes from the street for nothing: enough for a rack instead of the old computer. */ grid: 5, /** Tokens that are not real, for whoever tries it without an account. */ trial: 3000 } as const;

/** Each house: cells wide and deep, and how many servers fit on each floor, from the ground up. `loft` is one more floor on top, for the armoury and what is on show. `price` is what the step up to it costs. */
export interface HouseSpec { price: number; w: number; d: number; slots: readonly number[]; loft: boolean }
export const HOUSES: readonly HouseSpec[] = [
  { price: 0, w: 4, d: 3, slots: [2], loft: false },
  { price: 500, w: 6, d: 3, slots: [4], loft: false },
  { price: 1500, w: 6, d: 4, slots: [4, 5], loft: false },
  // From here on each one is worth more than changing racks for blades, once its new floor is full. So the house grows first.
  { price: 2500, w: 8, d: 4, slots: [4, 7, 7], loft: true },
  { price: 3500, w: 8, d: 4, slots: [4, 7, 7, 7], loft: true },
  { price: 4500, w: 8, d: 5, slots: [4, 7, 7, 7, 7], loft: true },
  { price: 5500, w: 8, d: 5, slots: [4, 7, 7, 7, 7, 7], loft: true },
];

/** `inside` takes one place on a floor. The rest stands outside, on `w` by `d` cells. Servers have `compute` and use `power`; stations `give` it. */
export interface ThingSpec { price: number; inside?: true; w: number; d: number; compute?: number; power?: number; give?: number; /** Whether it gives more with room around it: see `airOf`. */ air?: true; /** Something to walk over. */ flat?: true; /** Low enough for the wind to go over it. What is flat is too. */ low?: true; /** The house gives it for an errand: it cannot be bought or sold, and there is only one. */ given?: true; /** One is all that there can be. */ only?: true; /** It defends the plot: see defences.ts. */ defends?: true }
export const THINGS = {
  // The better one is, the less room and energy each unit of computing takes.
  old: { price: 120, inside: true, w: 1, d: 1, compute: 2, power: 2 },
  rack: { price: 550, inside: true, w: 1, d: 1, compute: 8, power: 5 },
  blade: { price: 3000, inside: true, w: 1, d: 1, compute: 26, power: 10 },
  quantum: { price: 11_000, inside: true, w: 1, d: 1, compute: 70, power: 16 },
  mega: { price: 60_000, w: 5, d: 5, compute: 400, power: 90 },

  solar: { price: 200, w: 2, d: 2, give: 4 },
  windmill: { price: 600, w: 2, d: 2, give: 10, air: true },
  generator: { price: 2000, w: 3, d: 2, give: 26 },
  reactor: { price: 12_000, w: 4, d: 4, give: 110 },

  path: { price: 10, w: 1, d: 1, flat: true },
  flowers: { price: 60, w: 2, d: 1, low: true },
  hedge: { price: 40, w: 1, d: 1 },
  sapling: { price: 80, w: 1, d: 1 },
  lamp: { price: 120, w: 1, d: 1 },
  bench: { price: 150, w: 2, d: 1, low: true },
  parasol: { price: 350, w: 2, d: 2 },
  pond: { price: 900, w: 4, d: 3, low: true },
  gem: { price: 2500, w: 2, d: 2 },
  goose: { price: 7500, w: 2, d: 2 },

  // The land has some at first. Whoever clears them can have others.
  tree: { price: 30, w: 1, d: 1 },
  rock: { price: 20, w: 1, d: 1, low: true },

  fence: { price: 25, w: 1, d: 1, low: true },
  vegetables: { price: 90, w: 2, d: 2, low: true },
  bulbs: { price: 300, w: 4, d: 1, low: true },
  statue: { price: 12_000, w: 2, d: 2 },
  // Only on the shelf of the week: see shelf.ts.
  sunflowers: { price: 70, w: 1, d: 1 },
  mailbox: { price: 100, w: 1, d: 1, low: true },
  flamingo: { price: 150, w: 1, d: 1, low: true },
  hammock: { price: 250, w: 3, d: 1, low: true },
  swing: { price: 350, w: 3, d: 2 },
  campfire: { price: 450, w: 2, d: 2, low: true },
  duckpool: { price: 900, w: 3, d: 3, low: true },
  arcade: { price: 1200, w: 1, d: 1 },
  telescope: { price: 1800, w: 2, d: 2 },
  fountain: { price: 3000, w: 3, d: 3 },
  stage: { price: 5000, w: 4, d: 3 },
  dish: { price: 8000, w: 3, d: 3 },
  // Only from errands: see errands.ts.
  wormery: { price: 0, w: 2, d: 1, low: true, given: true },
  planter: { price: 0, w: 2, d: 1, low: true, given: true },
  scooter: { price: 0, w: 2, d: 1, low: true, given: true },
  cart: { price: 0, w: 2, d: 1, low: true, given: true },
  flag: { price: 0, w: 1, d: 1, given: true },
  cloud: { price: 0, w: 2, d: 2, given: true },
  goo: { price: 0, w: 2, d: 2, given: true },
  padlock: { price: 0, w: 2, d: 2, given: true },
  shard: { price: 0, w: 2, d: 2, given: true },
  // Only for going all the way on the island: see FEATS in errands.ts.
  trophy: { price: 0, w: 1, d: 1, given: true },
  // For knowing a weapon well: see mastery.ts.
  armstand: { price: 0, w: 2, d: 1, given: true },
  // What it does is in bench.ts. This is its first level.
  workbench: { price: BENCH_LEVELS[0].price, w: 2, d: 1, low: true, only: true },
  // What they do is in defences.ts. These are their first levels.
  turret: { price: DEFENCES.turret[0].price, w: 1, d: 1, defends: true },
  mortar: { price: DEFENCES.mortar[0].price, w: 2, d: 2, defends: true },
  captcha: { price: DEFENCES.captcha[0].price, w: 1, d: 1, defends: true },
  // For holding out against the waves: see FEATS in errands.ts.
  scarecrow: { price: 0, w: 1, d: 1, given: true },
  siren: { price: 0, w: 1, d: 1, given: true },
  cannon: { price: 0, w: 2, d: 1, low: true, given: true },
  golem: { price: 0, w: 2, d: 2, given: true },
  // Add at the end: a page from before says how many of these it knows. See `known`.
} as const satisfies Record<string, ThingSpec>;
export type ThingId = keyof typeof THINGS;
export const THING_IDS = Object.keys(THINGS) as ThingId[];
export const thingOf = (id: ThingId): ThingSpec => THINGS[id];
/** What a page from before the shelf of the week knows, which is the first ones. */
export const FIRST_THINGS = THING_IDS.indexOf('fence');
export const isThing = (id: unknown): id is ThingId => typeof id === 'string' && Object.hasOwn(THINGS, id);

/** Where something is. On a `floor`, `x` is the place along the wall and `y` is 0. Outside, `floor` is null and `x`, `y` is its corner closest to the back on the left. `turn` is how many quarters it has turned: 0 looks at the street and 1 to the right. */
export interface Spot { floor: number | null; x: number; y: number; turn: Turn }
export type Turn = 0 | 1 | 2 | 3;
export const isTurn = (v: unknown): v is Turn => v === 0 || v === 1 || v === 2 || v === 3;
/** `paid` is what it cost, if it was not there from the start, and `at` when it was bought, in milliseconds, for as long as all of it comes back. `was` is the server
 * that it has taken the place of, and what that one gave: during that time it can come back. `level` is of the workbench and of what defends, from the second one on. */
export interface Thing extends Spot { id: number; kind: ThingId; paid?: number; at?: number; was?: Was; level?: number }
export interface Was { kind: ThingId; paid?: number; at?: number; gave: number }
export interface Plot { /** Which of HOUSES. */ house: number; things: Thing[]; /** The next `id`. */ next: number; paint: Paint; /** What the house has given, once each. Whatever of it is not in `things` is put away. */ gifts?: readonly ThingId[]; /** Not there until something changes. */ past?: Past }
/** What has been done in the last minutes, from the first to the last, to undo it backwards. `n` is how many times the plot has changed in all: whoever undoes says it, so nobody undoes something other than what they see. */
export interface Past { n: number; done: readonly Change[] }
/** What one did at once. `at` is when it began, so nothing that is added later makes it last longer, and `cost` what it took in all. */
export interface Change { at: number; cost: number; parts: readonly Piece[] }
/** How something was before: a thing, or null if it was not there, or the colour of a part of the house, and whether the one in its place was bought then. */
export type Piece = { id: number; was: Thing | null } | { part: PlotPart; was: RoofColor | WallColor; bought?: true };

/** Colours for the house, and what each one costs. Once bought it is there for ever, to change back and forth. How each one looks is for the page. */
export const PAINTS = {
  roof: { coral: 0, sky: 0, sage: 0, lemon: 200, lilac: 400, rose: 800, cream: 1500, night: 3000 },
  walls: { sky: 0, cream: 0, rose: 0, mint: 200, lemon: 400, peach: 800, lilac: 1500, snow: 3000 },
} as const;
export type PlotPart = keyof typeof PAINTS;
export type RoofColor = keyof typeof PAINTS.roof;
export type WallColor = keyof typeof PAINTS.walls;
/** What the house wears, and the colours that were bought, such as "roof:lemon". */
export interface Paint { roof: RoofColor; walls: WallColor; has: readonly string[] }
export const isPlotPart = (v: unknown): v is PlotPart => v === 'roof' || v === 'walls';
export const isColor = (part: PlotPart, v: unknown): v is RoofColor & WallColor => typeof v === 'string' && Object.hasOwn(PAINTS[part], v);
/** What it takes to wear a colour: nothing if it is free or bought. */
export const paintCost = ({ paint }: Pick<Plot, 'paint'>, part: PlotPart, color: RoofColor | WallColor) => (paint.has.includes(`${part}:${color}`) ? 0 : (PAINTS[part] as Record<string, number>)[color]!);
export const FIRST_PAINT: Paint = { roof: 'coral', walls: 'sky', has: [] };

/** `undo` takes back the last change, and `n` is the one of `Past` that the page has seen. With `on`, which is the same number, something goes together with the change before it, if nothing else has happened since. */
export type PlotAction = ({ a: 'undo'; n: number } | { a: 'grow' } | ({ a: 'put'; kind: ThingId } & Spot) | ({ a: 'move'; id: number } & Spot) | { a: 'swap'; id: number; kind: ThingId } | { a: 'sell'; id: number } | { a: 'improve'; id: number } | { a: 'paint'; part: PlotPart; color: RoofColor | WallColor }) & { on?: number };
/** Why not: it does not go there, there is something there, there is no such thing or colour, there is no bigger house, there are too many things, it is not on sale this week it has not been given or is already out, that is not the last thing that was done or it is too late to undo it, the servers do not compute enough for it, or it is as good as it gets. */
export type PlotRefusal = 'bad_spot' | 'taken' | 'no_thing' | 'biggest' | 'plot_full' | 'not_now' | 'not_yours' | 'not_last' | 'low_capacity' | 'top_level';

const LAND: readonly [ThingId, number, number][] = [
  ['tree', 1, 1], ['tree', 3, 0], ['tree', 14, 0], ['tree', 16, 1], ['tree', 0, 5], ['tree', 17, 6], ['tree', 2, 8], ['tree', 15, 9], ['tree', 1, 12], ['tree', 16, 13], ['tree', 4, 15], ['tree', 13, 16], ['tree', 0, 16],
  ['rock', 3, 4], ['rock', 14, 4], ['rock', 5, 10], ['rock', 12, 12], ['rock', 16, 16], ['rock', 2, 14],
];
/** What everybody starts with: an old computer that already works, and land to clear. */
export function newPlot(): Plot {
  const things: Thing[] = [{ id: GIFT, kind: 'old', floor: 0, x: 0, y: 0, turn: 0 }, ...LAND.map(([kind, x, y], i): Thing => ({ id: i + 2, kind, floor: null, x, y, turn: 0 }))]; return { house: 0, things, next: things.length + 1, paint: FIRST_PAINT };
}

export interface Area { x: number; y: number; w: number; d: number }
/** The ground under the house: in the middle, one cell away from the back. */
export const houseArea = (level: number): Area => { const { w, d } = HOUSES[level]!; return { x: (PLOT.cells - w) / 2, y: 1, w, d }; };
/** The ground that something takes outside. */
export const areaOf = (kind: ThingId, { x, y, turn }: Pick<Spot, 'x' | 'y' | 'turn'>): Area => { const { w, d } = thingOf(kind); return turn % 2 ? { x, y, w: d, d: w } : { x, y, w, d }; };
export const overlap = (a: Area, b: Area) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
/** The way from the street to the door stays free, or one's own bit could not get in. */
export const DOORWAY: Area = { x: PLOT.cells / 2 - 1, y: 4, w: 2, d: PLOT.cells - 4 };

/** Whether something can be there. `self` is the one that moves, which is not in its own way. */
export function fits({ house, things }: Plot, kind: ThingId, { floor, x, y, turn }: Spot, self = 0): PlotRefusal | null {
  const spec = thingOf(kind); if (![x, y].every(Number.isInteger) || x < 0 || y < 0 || !isTurn(turn)) return 'bad_spot';
  if (spec.inside) {
    if (floor === null || !Number.isInteger(floor) || y !== 0 || turn !== 0 || x >= (HOUSES[house]!.slots[floor] ?? 0)) return 'bad_spot';
    return things.some((o) => o.id !== self && o.floor === floor && o.x === x) ? 'taken' : null;
  }
  if (floor !== null) return 'bad_spot';
  const area = areaOf(kind, { x, y, turn }); if (area.x + area.w > PLOT.cells || area.y + area.d > PLOT.cells || (!spec.flat && overlap(area, DOORWAY))) return 'bad_spot';
  return overlap(area, houseArea(house)) || things.some((o) => o.id !== self && o.floor === null && overlap(area, areaOf(o.kind, o))) ? 'taken' : null;
}
export const saleOf = (kind: ThingId) => Math.floor(thingOf(kind).price * PLOT.sale);
/** The number of the computer that everybody starts with. Nobody paid for it, so it gives nothing back. */
export const GIFT = 1;
/** Whether it was there from the start. Clearing it gives nothing. */
export const isLand = ({ id, paid }: Pick<Thing, 'id' | 'paid'>) => paid === undefined && id !== GIFT;
/** Whether it is so new that all of it comes back. */
export const isFresh = ({ at }: Pick<Thing, 'at'>, now: number) => at !== undefined && Math.abs(now - at) < PLOT.undo * 60_000;
/** What the house has given and is not out. */
export const putAway = ({ gifts = [], things }: Pick<Plot, 'gifts' | 'things'>) => gifts.filter((g) => !things.some((t) => t.kind === g));
/** What selling this one gives back: all that was paid during the first minutes, and later a part of it, whatever it costs today. */
export const giveBack = (it: Pick<Thing, 'paid' | 'at'>, now = Date.now()) => (isFresh(it, now) ? it.paid ?? 0 : Math.floor((it.paid ?? 0) * PLOT.sale));
/** How many more of a kind there can be: what one walks over and what defends have limits of their own, and servers only that of the house. */
export function leftOf({ house, things }: Plot, kind: ThingId): number {
  const { inside, flat, only, defends } = thingOf(kind); if (only && things.some((t) => t.kind === kind)) return 0; const most = defends ? MOST_DEFENCES : inside ? HOUSES[house]!.slots.reduce((n, s) => n + s, 0) : flat ? PLOT.flat : PLOT.most;
  return Math.max(0, most - things.reduce((n, t) => { const s = thingOf(t.kind); return n + Number(!!s.inside === !!inside && !!s.flat === !!flat && !!s.defends === !!defends); }, 0));
}

/** Does something with a plot, or says why not. The one it gets stays as it was. `cost` is what it takes in tokens, and below zero what it gives back. Whether there are enough is for whoever calls. `now` is the time of the server, in milliseconds. */
export function act(plot: Plot, o: PlotAction, now = Date.now()): { plot: Plot; cost: number } | PlotRefusal {
  if (o.a === 'undo') return undo(plot, o.n, now); const r = change(plot, o, now); return typeof r === 'string' ? r : { ...r, plot: { ...r.plot, past: remember(plot, o, r, now) } };
}
/** What can still be undone. If one of them is too old, so is everything from before it. */
export const undoable = ({ past }: Pick<Plot, 'past'>, now: number): readonly Change[] => { const done = past?.done ?? []; return done.slice(done.findLastIndex((c) => !isFresh(c, now)) + 1); };
/** A bigger house stays, and with it what was done before: things may have moved out of its way. */
function remember(plot: Plot, o: Exclude<PlotAction, { a: 'undo' }>, { plot: after, cost }: { plot: Plot; cost: number }, now: number): Past {
  const before = plot.past?.n ?? 0, n = before + 1; if (o.a === 'grow') return { n, done: [] }; const done = [...undoable(plot, now)], last = done.at(-1);
  let part: Piece; if (o.a === 'paint') { if (after.paint[o.part] === plot.paint[o.part]) return { n, done }; part = { part: o.part, was: plot.paint[o.part], ...(after.paint.has.length > plot.paint.has.length ? { bought: true as const } : {}) }; }
  else { const id = o.a === 'put' ? plot.next : o.id, was = plot.things.find((t) => t.id === id) ?? null; if (o.a === 'move' && was && was.floor === o.floor && was.x === o.x && was.y === o.y && was.turn === o.turn) return { n, done }; part = { id, was }; }
  if (last && o.on === before && last.parts.length < PLOT.past) done[done.length - 1] = { ...last, cost: last.cost + cost, parts: [...last.parts, part] }; else done.push({ at: now, cost, parts: [part] });
  let all = done.reduce((m, c) => m + c.parts.length, 0); while (all > PLOT.past && done.length > 1) all -= done.shift()!.parts.length; return { n, done };
}
/** Everything as it was before the last change, for what it gave or took then. That is never a way of winning: what was bought gives back what it cost while it is so new that selling it would too, and what was sold takes what it gave. */
function undo(plot: Plot, n: number, now: number): { plot: Plot; cost: number } | PlotRefusal {
  const done = undoable(plot, now), last = done.at(-1); if (!last || plot.past?.n !== n) return 'not_last'; let { things, paint } = plot;
  for (const p of [...last.parts].reverse()) {
    if (!('id' in p)) { paint = { ...paint, [p.part]: p.was, has: p.bought ? paint.has.filter((c) => c !== `${p.part}:${paint[p.part]}`) : paint.has }; continue; }
    const { id, was } = p, rest = things.filter((t) => t.id !== id); if (was) { const there = { ...plot, things: rest }, no = fits(there, was.kind, was); if (no) return no; if (!leftOf(there, was.kind)) return 'plot_full'; rest.push(was); rest.sort((a, b) => a.id - b.id); } things = rest;
  }
  return { plot: { ...plot, things, paint, past: { n: n + 1, done: done.slice(0, -1) } }, cost: 0 - last.cost };
}
function change(plot: Plot, o: Exclude<PlotAction, { a: 'undo' }>, now: number): { plot: Plot; cost: number } | PlotRefusal {
  if (o.a === 'grow') {
    const house = plot.house + 1, next = HOUSES[house]; if (!next) return 'biggest';
    return plot.things.some((t) => t.floor === null && overlap(areaOf(t.kind, t), houseArea(house))) ? 'taken' : { plot: { ...plot, house }, cost: next.price };
  }
  if (o.a === 'put') {
    if (!isThing(o.kind)) return 'no_thing'; if (thingOf(o.kind).given && !putAway(plot).includes(o.kind)) return 'not_yours'; if (!onSale(o.kind, now)) return 'not_now'; if (!thingOf(o.kind).inside && !leftOf(plot, o.kind)) return 'plot_full'; if (o.kind === 'workbench' && earning(plot, now) < BENCH_LEVELS[0].compute) return 'low_capacity';
    const { kind, floor, x, y, turn } = o, paid = thingOf(kind).price, no = fits(plot, kind, o); return no ?? { plot: { ...plot, things: [...plot.things, { id: plot.next, kind, floor, x, y, turn, paid, at: now }], next: plot.next + 1 }, cost: paid };
  }
  if (o.a === 'paint') {
    if (!isColor(o.part, o.color)) return 'no_thing'; const { part, color } = o, cost = paintCost(plot, part, color), { has } = plot.paint; return { plot: { ...plot, paint: { ...plot.paint, [part]: color, has: cost ? [...has, `${part}:${color}`] : has } }, cost };
  }
  const it = plot.things.find((t) => t.id === o.id); if (!it) return 'no_thing';
  // Undoing it gives all of it back while it is new, as with everything. Selling the bench gives what it does by when it was bought.
  if (o.a === 'improve') {
    const up = (price: number) => ({ plot: { ...plot, things: plot.things.map((t) => (t === it ? { ...t, level: benchLevel(it) + 1, paid: (t.paid ?? 0) + price } : t)) }, cost: price });
    if (isDefence(it.kind)) { const price = nextDefence(it); return price === null ? 'top_level' : up(price); }
    if (it.kind !== 'workbench') return 'no_thing'; const next = BENCH_LEVELS[benchLevel(it)]; if (!next) return 'top_level'; if (earning(plot, now) < next.compute) return 'low_capacity';
    return up(next.price);
  }
  // One server in the place of another: what the old one gives is taken off the price.
  if (o.a === 'swap') {
    if (!isThing(o.kind) || !thingOf(o.kind).inside || !thingOf(it.kind).inside) return 'no_thing'; if (o.kind === it.kind) return 'taken';
    const { kind, paid: before, at, was: _, ...place } = it, paid = thingOf(o.kind).price, gave = giveBack(it, now), was: Was = { kind, ...(before === undefined ? {} : { paid: before }), ...(at === undefined ? {} : { at }), gave };
    return { plot: { ...plot, things: plot.things.map((t) => (t === it ? { ...place, kind: o.kind, paid, at: now, was } : t)) }, cost: paid - gave };
  }
  // Changing one's mind about that brings the old one back, and everything is as it was.
  if (o.a === 'sell' && it.was && isFresh(it, now)) {
    const { was: { gave, ...old }, kind: _, paid: __, at: ___, ...place } = it; return { plot: { ...plot, things: plot.things.map((t) => (t === it ? { ...place, ...old } : t)) }, cost: gave - giveBack(it, now) };
  }
  if (o.a === 'sell') return { plot: { ...plot, things: plot.things.filter((t) => t !== it) }, cost: -giveBack(it, now) };
  const { floor, x, y, turn } = o, no = fits(plot, it.kind, o, it.id); return no ?? { plot: { ...plot, things: plot.things.map((t) => (t === it ? { ...t, floor, x, y, turn } : t)) }, cost: 0 };
}

export interface Balance { /** Energy there is, and what the servers that are on use of it. */ power: number; used: number; /** What all of them would use. */ wanted: number; compute: number; /** The servers that are on. */ on: ReadonlySet<number> }
/** The ground where something stops the wind: the house, and what stands outside and is not low. */
function sheltered({ house, things }: Pick<Plot, 'house' | 'things'>): Uint8Array {
  const N = PLOT.cells, cells = new Uint8Array(N * N), fill = ({ x, y, w, d }: Area) => { for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) cells[j * N + i] = 1; };
  fill(houseArea(house)); for (const t of things) { const s = thingOf(t.kind); if (t.floor === null && !s.inside && !s.flat && !s.low) fill(areaOf(t.kind, t)); }
  return cells;
}
/** The sides from which the wind gets to something: behind, on the right, in front and on the left. A side is a row of cells next to it, and past the edge of the plot there is always wind. */
export interface Air { back: boolean; right: boolean; front: boolean; left: boolean }
export function airOf(plot: Pick<Plot, 'house' | 'things'>, t: Pick<Thing, 'kind' | 'x' | 'y' | 'turn'>, cells = sheltered(plot)): Air {
  const N = PLOT.cells, { x, y, w, d } = areaOf(t.kind, t), clear = (i: number, j: number, wide: number, deep: number) => { for (let b = j; b < j + deep; b++) for (let a = i; a < i + wide; a++) if (a >= 0 && b >= 0 && a < N && b < N && cells[b * N + a]) return false; return true; };
  return { back: clear(x, y - 1, w, 1), right: clear(x + w, y, 1, d), front: clear(x, y + d, w, 1), left: clear(x - 1, y, 1, d) };
}
const energyIn = (plot: Pick<Plot, 'house' | 'things'>, t: Thing, cells?: Uint8Array) => { const { give = 0, air } = thingOf(t.kind); return air ? give + Object.values(airOf(plot, t, cells)).filter(Boolean).length : give; };
/** What a station gives where it is: a windmill, one more for each side with wind. */
export const energyOf = (plot: Pick<Plot, 'house' | 'things'>, t: Thing) => energyIn(plot, t);

/**
 * Who gets energy: the servers that together compute the most with what there is, so one more server or station never makes it worse unless it takes the wind away from a windmill. Of two ways that give the same, the one that uses less, and then the one with
 * those that were there before.
 */
export function balanceOf(plot: Pick<Plot, 'house' | 'things'>): Balance {
  const { things } = plot, cells = things.some((t) => thingOf(t.kind).air) ? sheltered(plot) : undefined, power = PLOT.grid + things.reduce((n, t) => n + energyIn(plot, t, cells), 0), on = new Set<number>();
  const servers = things.flatMap((t) => { const { compute = 0, power: needs = 0 } = thingOf(t.kind); return compute ? [{ id: t.id, compute, needs }] : []; }).sort((a, b) => b.id - a.id), wanted = servers.reduce((n, s) => n + s.needs, 0), most = Math.min(power, wanted);
  // For each amount of energy, the most that the servers seen so far can compute with it, and whether the last one is part of that.
  const best = new Array<number>(most + 1).fill(0), takes = servers.map((s) => { const row = new Uint8Array(most + 1); for (let p = most; p >= s.needs; p--) { const n = best[p - s.needs]! + s.compute; if (n >= best[p]!) { best[p] = n; row[p] = 1; } } return row; });
  const compute = best[most]!; let left = best.indexOf(compute); const used = left;
  for (let i = servers.length - 1; i >= 0; i--) if (takes[i]![left]) { on.add(servers[i]!.id); left -= servers[i]!.needs; }
  return { power, used, wanted, compute, on };
}

/** The points that it gives in the leagues in a day: see `pointsOf`. That and the workbench are what capacity is for. */
export const pointsADay = (compute: number) => compute * 24;
/** The computing that counts, for the leagues and for the workbench. What is so new that all of it comes back does not, nor does the energy it gives: otherwise buying and giving back would be a way of having it for nothing. */
export const earning = (plot: Plot, now: number) => balanceOf({ ...plot, things: plot.things.filter((t) => !isFresh(t, now)) }).compute;

/** What the server says of a plot: `now` is what time it is there. */
export interface PlotState { plot: Plot; now: number; /** How the errands of the house go. Only for accounts. */ errands?: Errands; /** What their workbench knows. Only for accounts. */ bench?: BenchState; /** How they have done against the waves. Only for accounts. */ waves?: WaveState }
/** What a page that knows so many kinds can draw. One that was open before an update must not break because somebody has something newer. */
export const known = <T extends Pick<Thing, 'kind'>>(things: readonly T[], kinds: number): T[] => things.filter((t) => THING_IDS.indexOf(t.kind) < kinds);

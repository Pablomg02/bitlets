/** What to do next: always one thing. What they have marked or, if they have not, the closest that makes the plot better. */
import { HOUSES, PLOT, THINGS, areaOf, backAt, giveBack, isThing, isWeekly, onSale, thingOf, type Plot, type Thing, type ThingId } from '@bitlets/shared';
import { SHELVES, balance, clearing, deal, growing, isLeft, isOffered, propose, reserved, slots, squeeze } from './place.ts';

/** What somebody can save for. */
export type Plan = ThingId | 'house';
export const isPlan = (v: unknown): v is Plan => v === 'house' || (isThing(v) && !thingOf(v).given);
/**
 * `plan`: what they have marked. `off`: there are servers without energy. `energy`: the next server would leave something without it. `room`: there is no place for another server. `clear`: something is in the
 * way of the bigger house. `space`: it fits nowhere until something moves. `back`: it is not on sale this week.
 */
export interface Goal { why: 'plan' | 'off' | 'energy' | 'room' | 'clear' | 'space' | 'server' | 'nice' | 'back'; what: Plan; /** What it takes in the end, once the server that leaves its place has been paid. */ price: number; /** Servers without energy, or things in the way. */ n: number; /** When it is on sale again. */ back?: number }
const INSIDE = SHELVES.servers.filter((k) => thingOf(k).inside), OUTSIDE = SHELVES.servers.filter((k) => !thingOf(k).inside);
/** Tokens that a unit of energy costs, more or less, to compare servers with what they need. */
const ENERGY = 45;
/** What a step may cost: what there is, half of what the plot has cost so far or, on the first days, this. */
const FIRST = 700;

/** The cheapest station that is enough by itself, so that doing what it says solves it. Several small ones may cost a little less, but they fill the garden and take several goals. */
export function stationFor(more: number): { kind: ThingId; price: number } { const list = SHELVES.energy.map((kind) => { const { give, price } = thingOf(kind), n = Math.ceil(more / give!); return { kind, n, price: n * price }; }); return list.filter((s) => s.n === 1).sort((a, b) => a.price - b.price)[0] ?? list.at(-1)!; }
/** Never something with no place for it: then making room comes first. */
const placed = (plot: Plot, g: Goal): Goal => (g.what === 'house' || thingOf(g.what).inside || propose(plot, g.what, reserved(plot)) ? g : { ...g, why: 'space', n: squeeze(plot, g.what)?.things.length ?? 0 });

const last = new WeakMap<Plot, { key: string; goal: Goal | null }>();
/** `now` is the time of the server: a server that has just been bought gives back more to whoever changes it. Worked out once while nothing changes: it takes some milliseconds with a full plot, and the page asks each time that it is written. */
export function goalOf(plot: Plot, tokens: number, plan: Plan | null = null, now = Date.now()): Goal | null { const q = last.get(plot), key = `${tokens} ${plan} ${Math.floor(now / 10_000)}`; if (q?.key === key) return q.goal; const goal = find(plot, tokens, plan, now); last.set(plot, { key, goal }); return goal; }
function find(plot: Plot, tokens: number, plan: Plan | null, now: number): Goal | null {
  const next = HOUSES[plot.house + 1], bigger = (why: 'plan' | 'room'): Goal => { const n = growing(plot).rest.length; return { why: n ? 'clear' : why, what: 'house', price: next!.price, n }; };
  if (plan && plan !== 'house' && isWeekly(plan) && !onSale(plan, now)) return { why: 'back', what: plan, price: THINGS[plan].price, n: 0, back: backAt(plan, now) };
  /* One that is there already, because another tab has put it. */ if (plan === 'workbench' && !isLeft(plot, plan)) plan = null;
  if (plan === 'house' ? next : plan) return plan === 'house' ? bigger('plan') : placed(plot, { why: 'plan', what: plan!, price: deal(plot, plan!, now).cost, n: 0 });
  const b = balance(plot), servers = plot.things.filter((t) => thingOf(t.kind).compute), off = servers.filter((t) => !b.on.has(t.id));
  /** Energy that a station leaves in all, once what is in its way and does not fit anywhere else has gone. */
  const known = new Map<ThingId, number>(), leaves = (kind: ThingId) => { let n = known.get(kind); if (n === undefined) { const s = propose(plot, kind, reserved(plot)) ? null : squeeze(plot, kind), rest = s ? clearing(plot, s.things, areaOf(kind, s.spot)).rest : []; known.set(kind, (n = rest.some((t) => thingOf(t.kind).compute) ? 0 : thingOf(kind).give! - rest.reduce((m, t) => m + (thingOf(t.kind).give ?? 0), 0))); } return n; };
  /** The station that solves it, or null if there is no room for any that would. */
  const solves = (more: number) => { const { kind } = stationFor(more); return leaves(kind) >= Math.min(more, thingOf(kind).give!) ? kind : SHELVES.energy.find((k) => leaves(k) >= more) ?? null; };
  const station = (kind: ThingId, why: 'off' | 'energy') => placed(plot, { why, what: kind, price: thingOf(kind).price, n: off.length });
  if (off.length) { const more = b.wanted - b.power; return station(solves(more) ?? stationFor(more).kind, 'off'); }
  /** Whether it fits or could, without taking away anything that somebody has to move by hand. */
  const could = (kind: ThingId) => { if (propose(plot, kind, reserved(plot))) return true; const s = squeeze(plot, kind); return !!s && !clearing(plot, s.things, areaOf(kind, s.spot)).rest.length; };
  const room = slots(plot, 'old').some((s) => !s.swap), places = (h: number) => HOUSES[h]!.slots.reduce((n, k) => n + k, 0), energy = (n: number) => Math.max(0, n) * ENERGY;
  // The first house is full in a moment, and the second one is the first thing that one sees grow. Until then, what works with the energy that comes from the street: a station that gives light to nothing yet
  // would be a poor first thing to buy.
  if (!room && next && !plot.house) return bigger('room');
  const start = room && !plot.house && b.power === PLOT.grid ? INSIDE.find((k) => thingOf(k).power! <= b.power - b.used) : undefined; if (start) return { why: 'server', what: start, price: thingOf(start).price, n: 0 };
  const put = HOUSES.slice(0, plot.house + 1).reduce((n, h) => n + h.price, 0) + plot.things.reduce((n, t) => n + (t.paid ?? 0), 0), most = Math.max(tokens, FIRST, put * 0.5);
  /** `each` is what a unit of capacity costs, with its energy, and `by` the station that has to come first so that nothing goes off. */
  interface Way { kind: Plan; pay: number; each: number; by: ThingId | null }
  const way = (kind: ThingId, old: Thing | null): Way => { const { compute = 0, power = 0, price } = thingOf(kind), was = old ? thingOf(old.kind) : null, gain = compute - (was?.compute ?? 0), more = power - (was?.power ?? 0), pay = price - (old ? giveBack(old, now) : 0), lacks = more - (b.power - b.used), by = lacks > 0 ? solves(lacks) : null; return { kind, pay, each: gain > 0 && (lacks <= 0 || by) ? (pay + energy(more)) / gain : Infinity, by }; };
  const worst = servers.filter((t) => t.floor !== null).sort((x, y) => thingOf(x.kind).compute! - thingOf(y.kind).compute!)[0], ways: Way[] = [...INSIDE.map((k) => way(k, room ? null : worst ?? null)), ...OUTSIDE.filter((k) => isLeft(plot, k) && could(k)).map((k) => way(k, null))];
  // A bigger house counts with its new places full, or it would never be the best.
  if (!room && next) { const n = places(plot.house + 1) - places(plot.house); ways.push({ kind: 'house', pay: next.price, by: null, each: Math.min(...INSIDE.map((k) => { const { compute = 0, power = 0, price } = thingOf(k); return price > most ? Infinity : (next.price + n * (price + energy(power))) / (n * compute); })) }); }
  const good = ways.filter((w) => w.each < Infinity), best = good.filter((w) => w.pay <= most).sort((x, y) => x.each - y.each)[0] ?? good.sort((x, y) => x.pay - y.pay)[0];
  if (best?.kind === 'house') return bigger('room'); if (best) return best.by ? station(best.by, 'energy') : placed(plot, { why: 'server', what: best.kind, price: best.pay, n: 0 });
  // With everything working, the dearest that they do not have and could buy now.
  const nice = SHELVES.garden.filter((k) => isOffered(k, now) && isLeft(plot, k) && !plot.things.some((t) => t.kind === k) && propose(plot, k, reserved(plot))).sort((x, y) => THINGS[y].price - THINGS[x].price), pick = nice.find((k) => THINGS[k].price <= tokens) ?? nice.at(-1); return pick ? { why: 'nice', what: pick, price: THINGS[pick].price, n: 0 } : null;
}

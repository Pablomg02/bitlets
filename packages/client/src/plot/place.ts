/** What would happen if something went somewhere. All of it comes from the rules in `packages/shared`, so the server says the same. */
import { HOUSES, PLOT, THINGS, act, airOf, areaOf, balanceOf, energyOf, fits, giveBack, houseArea, isLand, isThing, isWeekly, leftOf, onSale, overlap, thingOf, type Area, type Balance, type Plot, type PlotAction, type PlotRefusal, type Spot, type Thing, type ThingId, type Turn } from '@bitlets/shared';

/** What goes: something new, or something that is already there. */
export type Goes = { kind: ThingId } | { id: number };
export interface Done { plot: Plot; cost: number; actions: PlotAction[]; /** The server that leaves its place to this one. */ swap: Thing | null; /** The thing itself. */ id: number }

/** Does several things in a row, or says why not. */
export function all(plot: Plot, actions: readonly PlotAction[], now = Date.now()): { plot: Plot; cost: number } | PlotRefusal { let cost = 0; for (const a of actions) { const r = act(plot, a, now); if (typeof r === 'string') return r; plot = r.plot; cost += r.cost; } return { plot, cost }; }

export function attempt(plot: Plot, what: Goes, { floor, x, y, turn }: Spot, now = Date.now()): Done | PlotRefusal {
  const spot = { floor, x, y, turn }; if ('id' in what) { const o: PlotAction = { a: 'move', id: what.id, ...spot }, r = act(plot, o, now); return typeof r === 'string' ? r : { ...r, actions: [o], swap: null, id: what.id }; }
  const o: PlotAction = { a: 'put', kind: what.kind, ...spot }, old = floor === null ? undefined : plot.things.find((t) => t.floor === floor && t.x === x), swap = old && better(what.kind, old.kind) ? old : null;
  const does: PlotAction = swap ? { a: 'swap', id: swap.id, kind: what.kind } : o, r = act(plot, does, now); return typeof r === 'string' ? r : { ...r, actions: [does], swap, id: swap?.id ?? plot.next };
}
const better = (a: ThingId, b: ThingId) => (thingOf(a).compute ?? 0) > (thingOf(b).compute ?? 0);

/** A place inside, and whether what is there would go. */
export interface Slot { spot: Spot; swap: boolean }
/** Every place where it can go inside, from the ground up. */
export function slots(plot: Plot, kind: ThingId, self = 0): Slot[] {
  return HOUSES[plot.house]!.slots.flatMap((n, floor) => Array.from({ length: n }, (_, x): Spot => ({ floor, x, y: 0, turn: 0 }))).flatMap((spot): Slot[] => { const there = plot.things.find((t) => t.id !== self && t.floor === spot.floor && t.x === spot.x); return !there ? [{ spot, swap: false }] : !self && better(kind, there.kind) ? [{ spot, swap: true }] : []; });
}
/** Out of sight, behind the wall. */
const hidden = (plot: Plot) => { const h = houseArea(plot.house); return { x: h.x, y: 0, w: h.w, d: h.y }; };
/** What hides whatever is behind it, seen from the street. */
const TALL: ReadonlySet<ThingId> = new Set<ThingId>(['mega', 'reactor', 'windmill', 'generator', 'parasol', 'tree', 'sapling', 'goose', 'gem', 'statue', 'sunflowers', 'swing', 'arcade', 'telescope', 'fountain', 'stage', 'dish', 'flag', 'cloud', 'goo', 'padlock', 'shard', 'trophy', 'armstand', 'scarecrow', 'siren', 'golem']);
/** What can be moved out of the way without asking: small, and only there to be looked at. */
export const isSmall = (kind: ThingId) => { const { w, d, inside, give, compute, defends } = thingOf(kind); return !inside && !give && !compute && !defends && w * d <= 2; };
/** A good place to start from, close to a cell: free, in sight, without hiding anything and out of the way of the house when it grows. Never on top of `away`. Null if there is no room. */
export function suggest(plot: Plot, kind: ThingId, near: { x: number; y: number }, turn: Turn = 0, self = 0, away: Area | null = null): Spot | null {
  if (thingOf(kind).inside) { const list = slots(plot, kind, self), of = (s: Spot) => thingOf(plot.things.find((t) => t.floor === s.floor && t.x === s.x)!.kind).compute ?? 0; return (list.find((s) => !s.swap) ?? list.sort((a, b) => of(a.spot) - of(b.spot))[0])?.spot ?? null; }
  let best: Spot | null = null, least = Infinity; const later = houseArea(HOUSES.length - 1), behind = hidden(plot), others = plot.things.filter((t) => t.floor === null && t.id !== self && !thingOf(t.kind).flat).map((t) => ({ a: areaOf(t.kind, t), tall: TALL.has(t.kind), land: isLand(t), air: !!thingOf(t.kind).air })), tall = TALL.has(kind), { flat, low, air } = thingOf(kind), /** What stops the wind of a windmill next to it. */ stops = !flat && !low, clear = { ...plot, things: plot.things.filter((t) => t.id !== self) };
  // Most places of a full plot are taken: seeing it on a map is much quicker than asking the rules for each.
  const map = new Uint8Array(PLOT.cells ** 2); for (const t of plot.things) if (t.floor === null && t.id !== self) { const a = areaOf(t.kind, t); for (let y = a.y; y < a.y + a.d; y++) map.fill(1, y * PLOT.cells + a.x, y * PLOT.cells + a.x + a.w); }
  for (const q of [turn, ((turn + 1) % 4) as Turn]) for (let y = 0; y < PLOT.cells; y++) for (let x = 0; x < PLOT.cells; x++) {
    if (map[y * PLOT.cells + x]) continue; const spot: Spot = { floor: null, x, y, turn: q }; if (fits(plot, kind, spot, self)) continue; const a = areaOf(kind, spot); if (away && overlap(a, away)) continue;
    const front = { ...a, y: a.y + a.d, d: 3 }, back = { ...a, y: a.y - 3, d: 3 }, hides = flat ? 0 : others.reduce((n, o) => n + (o.tall && overlap(o.a, front) ? (tall ? 1.5 : 4) : 0) + (tall && !o.land && !o.tall && overlap(o.a, back) ? 4 : 0) + (stops && o.air && overlap(a, { x: o.a.x - 1, y: o.a.y, w: o.a.w + 2, d: o.a.d }) ? 2.5 : 0) + (stops && o.air && overlap(a, { x: o.a.x, y: o.a.y - 1, w: o.a.w, d: o.a.d + 2 }) ? 2.5 : 0), 0) - (air ? 1.6 * Object.values(airOf(clear, { kind, ...spot })).filter(Boolean).length : 0);
    const far = Math.hypot(x + a.w / 2 - near.x, y + a.d / 2 - near.y) + (overlap(a, later) ? 30 : 0) + (overlap(a, behind) ? 60 : 0) + Math.min(9, hides) + (q === turn ? 0 : 40); if (far < least) { least = far; best = spot; }
  }
  return best;
}
/** The side of the plot with less on it, from the street: -1 is the left. */
function lighter({ things }: Plot): -1 | 1 { let more = 0; for (const t of things) { if (t.floor !== null || isLand(t) || thingOf(t.kind).flat) continue; const { x, w, d } = areaOf(t.kind, t); more += Math.sign(x + w / 2 - PLOT.cells / 2) * w * d; } return more < 0 ? 1 : -1; }
/** Where things of each kind look well, for whoever has not chosen a place: on the side with less, the tall ones behind and the low ones in front. */
export function home(kind: ThingId, plot: Plot): { x: number; y: number } {
  const { flat, w, d } = thingOf(kind); if (flat) return { x: 9, y: 5 }; const garden = shelfOf(kind) === 'garden', out = garden ? 2.6 + w / 2 : 5.2 + w / 4; return { x: PLOT.cells / 2 + lighter(plot) * out, y: garden ? (TALL.has(kind) ? 8 : 10.5) : TALL.has(kind) ? 1.5 + d / 2 : 8 };
}
/** Where a new one goes, for whoever has not said it. */
export const propose = (plot: Plot, kind: ThingId, away: Area | null = null) => suggest(plot, kind, home(kind, plot), 0, 0, away);
/** The ground of the next house. Whoever puts something there may, but nobody should be told to: it would have to go again. */
export const reserved = (plot: Plot): Area | null => (HOUSES[plot.house + 1] ? houseArea(plot.house + 1) : null);
/** When it fits nowhere: the place with the least in its way, and what that is. */
export function squeeze(plot: Plot, kind: ThingId, away: Area | null = reserved(plot)): { spot: Spot; things: Thing[] } | null {
  if (thingOf(kind).inside) return null; const land = { ...plot, things: [] }, near = home(kind, plot), later = houseArea(HOUSES.length - 1), out = plot.things.filter((t) => t.floor === null); let best: { spot: Spot; things: Thing[] } | null = null, least = Infinity;
  for (const turn of [0, 1] as const) for (let y = 0; y < PLOT.cells; y++) for (let x = 0; x < PLOT.cells; x++) {
    const spot: Spot = { floor: null, x, y, turn }; if (fits(land, kind, spot)) continue; const a = areaOf(kind, spot); if (away && overlap(a, away)) continue; const things = out.filter((t) => overlap(a, areaOf(t.kind, t)));
    const cost = things.reduce((n, t) => n + (isLand(t) ? 1 : isSmall(t.kind) ? 2 : 14 + thingOf(t.kind).price / 500), 0) + (overlap(a, later) ? 16 : 0) + (overlap(a, hidden(plot)) ? 3 : 0) + Math.hypot(x + a.w / 2 - near.x, y + a.d / 2 - near.y) * 0.1; if (cost < least) { least = cost; best = { spot, things }; }
  }
  return best;
}
/** Takes small things out of some ground, each to the closest place where it looks well. What has no other place goes if it was there from the start. `rest` is what somebody has to move by hand. */
export function clearing(plot: Plot, things: readonly Thing[], ground: Area): { plot: Plot; actions: PlotAction[]; rest: Thing[] } {
  const actions: PlotAction[] = [], rest: Thing[] = []; for (const t of things) {
    const a = areaOf(t.kind, t), to = isSmall(t.kind) ? suggest(plot, t.kind, { x: a.x + a.w / 2, y: a.y + a.d / 2 }, t.turn, t.id, ground) : null, o: PlotAction | null = to ? { a: 'move', id: t.id, ...to } : isLand(t) ? { a: 'sell', id: t.id } : null, r = o && act(plot, o);
    if (!o || !r || typeof r === 'string') { rest.push(t); continue; } plot = r.plot; actions.push(o);
  } return { plot, actions, rest };
}
/** Everything that a bigger house takes: what moves out of its way by itself, and what does not. */
export function growing(plot: Plot) { let g = grows.get(plot); if (!g) { const way = inTheWay(plot); grows.set(plot, (g = { way, ...clearing(plot, way, houseArea(Math.min(HOUSES.length - 1, plot.house + 1))) })); } return g; }
const grows = new WeakMap<Plot, { way: Thing[] } & ReturnType<typeof clearing>>();
/** What something new costs and adds in all, where it would go. In a full house it takes the place of the worst server, which is sold. */
export interface Deal { cost: number; compute: number; power: number; give: number; swap: Thing | null }
export function deal(plot: Plot, kind: ThingId, now = Date.now()): Deal {
  const { price, compute = 0, power = 0, give = 0, inside } = thingOf(kind), list = inside ? slots(plot, kind) : [], spot = list.length && list.every((s) => s.swap) ? suggest(plot, kind, { x: 0, y: 0 }) : null, swap = (spot && plot.things.find((t) => t.floor === spot.floor && t.x === spot.x)) ?? null; return { cost: price, compute, power, give, swap: null, ...(swap ? instead(kind, swap, now) : {}) };
}
/** The same for a server in the place of another one. */
export const instead = (kind: ThingId, swap: Thing, now = Date.now()): Deal => { const a = thingOf(kind), b = thingOf(swap.kind); return { cost: a.price - giveBack(swap, now), compute: (a.compute ?? 0) - (b.compute ?? 0), power: (a.power ?? 0) - (b.power ?? 0), give: 0, swap }; };
/** What the capacity would really be if a server went now where the page puts it, with the energy that there is: `more`, and `enough` if it did not lack any. Null when no place inside is left for it. The panel that comes after choosing it works it out in the same way. */
export interface Gain { more: number; enough: number }
export function gainOf(plot: Plot, kind: ThingId): Gain | null {
  let all = gains.get(plot); if (!all) gains.set(plot, (all = new Map())); let g = all.get(kind); if (g !== undefined) return g; const spot = propose(plot, kind) ?? squeeze(plot, kind)?.spot, done = spot && attempt(plot, { kind }, spot), inside = !!thingOf(kind).inside;
  // What is in its way has still to move, and then it goes there.
  const after = done && typeof done !== 'string' ? done.plot : inside ? null : { ...plot, things: [...plot.things, { id: plot.next, kind, floor: null, x: PLOT.cells, y: PLOT.cells, turn: 0 as const, ...spot }] }; const { on, compute } = balance(plot), old = done && typeof done !== 'string' ? done.swap : null; g = after && { more: balance(after).compute - compute, /* One that is off gives nothing that could be lost. */ enough: thingOf(kind).compute! - (old && on.has(old.id) ? thingOf(old.kind).compute! : 0) }; all.set(kind, g); return g;
}
const gains = new WeakMap<Plot, Map<ThingId, Gain | null>>();
/** The next one of a row, after two in a line. The first time it goes away from the house, and a fence goes on the way it stands. */
export function along(plot: Plot, kind: ThingId, last: Spot, before: Spot | null): Spot | null {
  const a = areaOf(kind, last), aside = kind === 'fence' && last.turn % 2 === 0 ? 1 : 0, dx = before ? Math.sign(last.x - before.x) : aside, dy = before ? Math.sign(last.y - before.y) : 1 - aside, one = !before || (dx === 0) !== (dy === 0);
  for (const [x, y] of [...(one ? [[last.x + dx * a.w, last.y + dy * a.d]] : []), [last.x + a.w, last.y], [last.x, last.y + a.d], [last.x - a.w, last.y], [last.x, last.y - a.d]] as const) { const s: Spot = { ...last, x, y }; if (!fits(plot, kind, s)) return s; }
  return suggest(plot, kind, { x: last.x + a.w / 2, y: last.y + a.d / 2 }, last.turn);
}
/** The corner from which something has its middle at a place, given in cells, without leaving the plot. */
export function around(kind: ThingId, x: number, y: number, turn: Turn): Spot { const { w, d } = areaOf(kind, { x: 0, y: 0, turn }), on = (v: number, size: number) => Math.min(PLOT.cells - size, Math.max(0, Math.round(v - size / 2))); return { floor: null, x: on(x, w), y: on(y, d), turn }; }
export const inTheWay = (plot: Plot): Thing[] => (HOUSES[plot.house + 1] ? plot.things.filter((t) => t.floor === null && overlap(areaOf(t.kind, t), houseArea(plot.house + 1))) : []);

const known = new WeakMap<Plot, Balance>();
/** The same as `balanceOf`, worked out once for each plot: they never change, there is a new one after every step. */
export function balance(plot: Plot): Balance { let b = known.get(plot); if (!b) known.set(plot, (b = balanceOf(plot))); return b; }

/** Energy that a server lacks to be on with everything else as it is. Zero if it is on. */
export function lacks(plot: Plot, id: number, b: Balance = balance(plot)): number { const t = plot.things.find((o) => o.id === id); return !t || b.on.has(id) ? 0 : Math.max(1, (thingOf(t.kind).power ?? 0) - (b.power - b.used)); }
/** Whether one more of a kind may be there, besides having a place. */
export const isLeft = (plot: Plot, kind: ThingId) => !!thingOf(kind).inside || leftOf(plot, kind) > 0;
/** The windmills that would have less wind than now, and how much energy goes with it. */
export function becalmed(before: Plot, after: Plot): { ids: number[]; less: number } {
  const ids: number[] = []; let less = 0; for (const t of after.things) { if (!thingOf(t.kind).air) continue; const was = before.things.find((o) => o.id === t.id); if (!was || was.x !== t.x || was.y !== t.y) continue; const n = energyOf(before, was) - energyOf(after, t); if (n > 0) { ids.push(t.id); less += n; } } return { ids, less };
}
export const windsOf = (plot: Plot, t: Thing) => energyOf(plot, t) - thingOf(t.kind).give!;
export const isServer = (kind: ThingId) => !!thingOf(kind).compute;
export type Shelf = 'servers' | 'energy' | 'garden' | 'defence';
export const SHELVES: Record<Shelf, ThingId[]> = { servers: [], energy: [], garden: [], defence: [] };
/* The workbench is with the house: see page.ts. */ for (const id of Object.keys(THINGS)) if (isThing(id) && id !== 'workbench') SHELVES[shelfOf(id)].push(id);
/** The garden in parts, so that one finds things on a phone. What the week brings and what the house gives are apart. */
export type Part = 'week' | 'plants' | 'things' | 'given';
export const PARTS: readonly Part[] = ['week', 'plants', 'things', 'given'];
const PLANTS: ReadonlySet<ThingId> = new Set<ThingId>(['path', 'fence', 'hedge', 'flowers', 'vegetables', 'sapling', 'tree', 'rock']);
export const partOf = (kind: ThingId): Part => (isWeekly(kind) ? 'week' : thingOf(kind).given ? 'given' : PLANTS.has(kind) ? 'plants' : 'things');
/** What is in a part, from the cheapest. */
export const waresOf = (part: Part) => SHELVES.garden.filter((k) => partOf(k) === part).sort((a, b) => THINGS[a].price - THINGS[b].price);
/** Whether somebody can buy one now. */
export const isOffered = (kind: ThingId, now: number) => !thingOf(kind).given && onSale(kind, now);
export function shelfOf(kind: ThingId): Shelf { return thingOf(kind).compute ? 'servers' : thingOf(kind).give ? 'energy' : thingOf(kind).defends ? 'defence' : 'garden'; }

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUSES, PLOT, Rng, THINGS, THING_IDS, act, areaOf, balanceOf, fits, houseArea, isLand, newPlot, overlap, saleOf, thingOf, type Plot, type PlotAction, type PlotState, type ThingId } from '@bitlets/shared';
import type { ApiError, Result } from '../src/net/api.ts';
import { HIGH, LOW, PITCH, TURN, arrival, everything, facing, fit, groundAt, kept, panned, pivot, project, standing, turned, zoomed, type Frame } from '../src/plot/camera.ts';
import { goalOf, isPlan, stationFor } from '../src/plot/goals.ts';
import { HALF, floorAt, into, rooms, slotAt } from '../src/plot/layout.ts';
import { LIGHT, MOMENTS, lightAt, momentOf, onwards } from '../src/plot/clock.ts';
import { along, attempt, becalmed, clearing, deal, growing, inTheWay, isSmall, lacks, propose, slots, squeeze, windsOf } from '../src/plot/place.ts';
import { PlotStore, type Keeper } from '../src/plot/store.ts';
import { trial } from '../src/plot/trial.ts';
import { Walker, open, route } from '../src/plot/walk.ts';

const go = (plot: Plot, ...all: PlotAction[]) => all.reduce((p, o) => { const r = act(p, o); assert.notEqual(typeof r, 'string', `${JSON.stringify(o)}: ${String(r)}`); return (r as { plot: Plot }).plot; }, plot);
const put = (plot: Plot, kind: ThingId) => { const spot = propose(plot, kind); assert.ok(spot, kind); const r = attempt(plot, { kind }, spot); assert.equal(typeof r, 'object', `${kind}: ${String(r)}`); return (r as { plot: Plot }).plot; };
const bare = (plot = newPlot()) => go(plot, ...plot.things.filter((t) => t.floor === null).map((t): PlotAction => ({ a: 'sell', id: t.id })));
const grown = (n: number, plot = bare()) => go(plot, ...Array.from({ length: n }, (): PlotAction => ({ a: 'grow' })));
const FRAMES: Frame[] = [[1280, 720], [390, 844], [320, 568], [568, 320]].map(([width, height]) => ({ width: width!, height: height!, x: 0, y: 60, w: width!, h: height! - 160 }));

/* ---------- Choosing a place ---------- */
test('everything that is sold has a good place on a new plot or on a cleared one', () => {
  for (const kind of THING_IDS) { const p = kind === 'mega' || kind === 'reactor' ? bare() : newPlot(), spot = propose(p, kind)!; assert.ok(spot, kind); assert.equal(fits(p, kind, spot), null, kind); if (spot.floor === null) assert.ok(!overlap(areaOf(kind, spot), houseArea(HOUSES.length - 1)), `${kind} would be in the way of the biggest house`); }
});
test('a server goes to the first free place, and then to that of the worst one', () => {
  let p = put(newPlot(), 'rack'); { const { id, kind, floor, x } = p.things.at(-1)!; assert.deepEqual([id, kind, floor, x], [21, 'rack', 0, 1]); } assert.equal(propose(p, 'old'), null, 'nobody changes a server for another as good');
  const spot = propose(p, 'blade')!; assert.deepEqual([spot.floor, spot.x], [0, 0]); const r = attempt(p, { kind: 'blade' }, spot); assert.ok(typeof r !== 'string'); assert.deepEqual([r.swap?.kind, r.cost, r.actions.map((a) => a.a), r.plot.things.length], ['old', THINGS.blade.price, ['swap'], p.things.length]); assert.ok(r.plot.things.some((t) => t.id === r.id && t.kind === 'blade'));
  p = r.plot; assert.deepEqual(slots(p, 'quantum').map((s) => s.swap), [true, true]); assert.equal(attempt(p, { kind: 'rack' }, spot), 'taken');
});
test('moving something says where it does not fit, and never costs', () => {
  const p = put(bare(), 'solar'), { id } = p.things.at(-1)!, to = (x: number, y: number) => attempt(p, { id }, { floor: null, x, y, turn: 0 }); assert.equal(to(8, 10), 'bad_spot'); assert.equal(to(8, 2), 'taken'); const r = to(12, 12); assert.ok(typeof r !== 'string'); assert.deepEqual([r.cost, r.swap, r.id], [0, null, id]);
});
test('without room it shows the place with the least in its way, and small things move out of it', () => {
  const p = put(put(newPlot(), 'mega'), 'mega'); assert.equal(propose(p, 'mega'), null); const s = squeeze(p, 'mega')!; assert.ok(s.things.length > 0 && s.things.every(isLand)); const c = clearing(p, s.things, areaOf('mega', s.spot)); assert.equal(c.rest.length, 0); assert.equal(fits(c.plot, 'mega', s.spot), null); assert.equal(c.plot.things.length, p.things.length, 'they have moved, not gone'); 
  const q = go(bare(), { a: 'put', kind: 'solar', floor: null, x: 5, y: 2, turn: 0 }), g = growing(q); assert.deepEqual([g.way.length, g.rest.length, g.actions.length], [1, 1, 0], 'a station is for its owner to move'); assert.ok(isSmall('bench') && isSmall('path') && !isSmall('solar') && !isSmall('pond') && !isSmall('rack'));
});
test('a bigger house moves paths and flowers out of its way by itself', () => {
  let p = go(grown(1), ...[4, 5, 6].map((y): PlotAction => ({ a: 'put', kind: 'path', floor: null, x: 8, y, turn: 0 })), { a: 'put', kind: 'flowers', floor: null, x: 6, y: 4, turn: 0 }); assert.equal(act(p, { a: 'grow' }), 'taken'); const g = growing(p); assert.deepEqual([g.way.length, g.rest.length], [2, 0]); p = go(p, ...g.actions, { a: 'grow' }); assert.equal(p.house, 2); assert.equal(p.things.filter((t) => t.kind === 'path').length, 3);
});
test('one after another, things go to both sides, and nothing low is behind something tall', () => {
  let p = grown(3); for (const k of ['windmill', 'solar', 'solar', 'generator', 'solar', 'windmill', 'pond', 'flowers', 'parasol'] as const) p = put(p, k); const out = p.things.filter((t) => t.floor === null).map((t) => ({ t, a: areaOf(t.kind, t) })), of = (side: number) => out.filter(({ a }) => Math.sign(a.x + a.w / 2 - 9) === side).length; assert.ok(of(-1) >= 3 && of(1) >= 3, `${of(-1)}, ${of(1)}`);
  for (const { t, a } of out) if (['solar', 'pond', 'flowers'].includes(t.kind)) for (const o of out) if (['windmill', 'generator', 'parasol'].includes(o.t.kind)) assert.ok(!overlap({ ...a, y: a.y + a.d, d: 2 }, o.a), `${o.t.kind} hides ${t.kind}`);
});
test('one after another they go on in a line', () => {
  const p = bare(), at = (x: number, y: number) => ({ floor: null, x, y, turn: 0 as const }); assert.deepEqual(along(p, 'path', at(8, 6), null), at(8, 7)); assert.deepEqual(along(p, 'hedge', at(4, 17), at(3, 17)), at(5, 17)); assert.deepEqual(along(p, 'flowers', at(2, 12), at(0, 12)), at(4, 12));
  const next = along(p, 'hedge', at(7, 17), at(6, 17))!; assert.equal(fits(p, 'hedge', next), null, 'at the end of the line it finds another place');
});
test('it says how much energy a server lacks', () => { const p = put(newPlot(), 'rack'); assert.equal(lacks(p, 21), 0); assert.equal(lacks(p, 1), 2, 'the first computer makes room for the rack'); assert.equal(lacks(put(p, 'solar'), 1), 0); });

test('a windmill looks for wind, and one knows who loses it', () => {
  const p = put(bare(), 'windmill'), mill = p.things.at(-1)!; assert.equal(windsOf(p, mill), 4); const { x, y } = mill, q = go(p, { a: 'put', kind: 'hedge', floor: null, x: x - 1, y, turn: 0 }); assert.deepEqual(becalmed(p, q), { ids: [mill.id], less: 1 }); assert.deepEqual(becalmed(q, p), { ids: [], less: 0 }); assert.equal(becalmed(p, go(p, { a: 'put', kind: 'path', floor: null, x: x - 1, y, turn: 0 })).less, 0, 'it goes over a path');
  let r = bare(); for (let i = 0; i < 4; i++) r = put(r, 'windmill'); for (const t of r.things.filter((o) => o.kind === 'windmill')) assert.ok(windsOf(r, t) >= 3, `${t.x},${t.y}: ${windsOf(r, t)}`);
});

/* ---------- What to do next ---------- */
test('the first steps lead somewhere: each goal makes the plot better, and there is always one', () => {
  let p = newPlot(), best = 0; const seen: string[] = [];
  let end = false; for (let i = 0; i < 1000; i++) {
    const g = goalOf(p, 1e9); if (!g || g.why === 'nice') { end = true; break; } seen.push(g.why); const b = balanceOf(p);
    if (g.why === 'clear') { p = go(p, ...growing(p).rest.map((t): PlotAction => ({ a: 'sell', id: t.id }))); continue; } if (g.what === 'house') { p = go(p, ...growing(p).actions, { a: 'grow' }); continue; }
    if (g.why === 'space') { const s = squeeze(p, g.what)!; assert.equal(s.things.length, g.n); const c = clearing(p, s.things, areaOf(g.what, s.spot)); p = go(c.plot, ...c.rest.map((t): PlotAction => ({ a: 'sell', id: t.id }))); assert.equal(fits(p, g.what, s.spot), null, 'and then it fits'); }
    p = put(p, g.what); const a = balanceOf(p); if (thingOf(g.what).compute) assert.ok(a.compute > b.compute, `${g.what}: ${b.compute} → ${a.compute}`); else assert.ok(a.power > b.power, g.what); best = Math.max(best, a.compute);
  }
  assert.ok(end, 'it does not go round in circles'); assert.ok(best > 1000, `${best} with ${seen.length} steps`); assert.equal(p.house, HOUSES.length - 1);
});
test('the goal is the closest one, what is off goes first, and none turns anything off', () => {
  assert.deepEqual(goalOf(newPlot(), 0), { why: 'server', what: 'old', price: THINGS.old.price, n: 0 }, 'the first thing that one buys works at once'); assert.deepEqual(goalOf(put(newPlot(), 'rack'), 0), { why: 'off', what: 'solar', price: THINGS.solar.price, n: 1 }); assert.deepEqual(goalOf(put(newPlot(), 'old'), 120), { why: 'room', what: 'house', price: HOUSES[1]!.price, n: 0 });
  assert.equal(goalOf(put(newPlot(), 'solar'), THINGS.rack.price)?.what, 'rack'); { let p = put(grown(1), 'solar'); for (let i = 0; i < 4; i++) p = put(put(put(p, 'solar'), 'solar'), 'rack'); assert.deepEqual([goalOf(p, 0)?.why, goalOf(p, 0)?.what], ['room', 'house'], 'a bigger house is worth more than changing the racks'); }
  const blocked = go(put(newPlot(), 'old'), { a: 'put', kind: 'solar', floor: null, x: 5, y: 2, turn: 0 }); assert.deepEqual([goalOf(blocked, 900)?.why, goalOf(blocked, 900)?.n], ['clear', 1]); assert.equal(goalOf(go(put(newPlot(), 'old'), { a: 'put', kind: 'hedge', floor: null, x: 6, y: 2, turn: 0 }), 900)?.why, 'room', 'small things move by themselves');
});
test('what they have marked is the goal, whatever else there is', () => {
  const p = put(newPlot(), 'rack'); assert.deepEqual(goalOf(p, 0, 'goose'), { why: 'plan', what: 'goose', price: THINGS.goose.price, n: 0 }); assert.deepEqual(goalOf(p, 0, 'house'), { why: 'plan', what: 'house', price: HOUSES[1]!.price, n: 0 }); assert.equal(goalOf(grown(HOUSES.length - 1), 0, 'house')?.what, goalOf(grown(HOUSES.length - 1), 0)?.what, 'there is no bigger one'); for (const v of ['toString', null, 3, 'houses']) assert.ok(!isPlan(v)); assert.ok(isPlan('pond') && isPlan('house'));
});
test('in a full house a server costs what is left after selling the one that goes', () => {
  const p = put(put(newPlot(), 'solar'), 'rack'), d = deal(p, 'blade'); assert.deepEqual([d.swap?.kind, d.cost, d.compute, d.power], ['old', THINGS.blade.price, 24, 8]); const q = put(put(p, 'windmill'), 'blade'), e = deal(q, 'quantum'); assert.equal(e.swap?.kind, 'rack'); assert.deepEqual([e.cost, e.compute, e.power], [THINGS.quantum.price - THINGS.rack.price, 62, 11], 'all of the rack comes back while it is new'); assert.equal(deal(q, 'quantum', Date.now() + 3_600_000).cost, THINGS.quantum.price - saleOf('rack'), 'and half of it later');
  const r = attempt(q, { kind: 'quantum' }, propose(q, 'quantum')!); assert.ok(typeof r !== 'string'); assert.equal(r.cost, e.cost, 'the card and the button say the same'); assert.equal(goalOf(q, 1e4, 'quantum')?.price, e.cost, 'and the goal'); assert.equal(deal(newPlot(), 'rack').swap, null);
});
test('the station that it names is enough by itself', () => { assert.deepEqual([3, 4, 5, 14, 90].map((n) => stationFor(n).kind), ['solar', 'solar', 'windmill', 'generator', 'reactor']); for (const n of [3, 5, 14, 90]) assert.ok(thingOf(stationFor(n).kind).give! >= n); assert.equal(stationFor(300).price, 3 * THINGS.reactor.price); });

/* ---------- The camera ---------- */
test('all of the plot fits, whatever the window and the house', () => {
  for (const f of FRAMES) for (const level of [0, HOUSES.length - 1]) { const e = everything(level, PITCH.home, f); for (const p of [[-HALF, 0, -HALF], [HALF, 0, HALF], [-HALF, 0, HALF], [0, 0, 0]] as const) { const [x, y] = project(p, e, f); assert.ok(x >= f.x - 1 && x <= f.x + f.w + 1 && y >= f.y - 1 && y <= f.y + f.h + 1, `${f.width}: ${x}, ${y}`); } assert.deepEqual(kept(arrival(level, f), level, f), arrival(level, f), 'coming in is inside of the limits'); }
});
test('a dot of the window and a place of the ground are the same thing both ways', () => {
  const f = FRAMES[0]!; for (const pitch of [PITCH.ground, PITCH.home]) { const e = facing([60, 0, 80], pitch, 1100); for (const [x, z] of [[0, 0], [-200, 150], [300, 300]] as const) { const [px, py] = project([x, 0, z], e, f), g = groundAt(px, py, e, f)!; assert.ok(Math.hypot(g.x - x, g.z - z) < 0.01); } } assert.equal(groundAt(640, 0, facing([0, 0, 0], 0.05, 1100), f), null, 'the sky is not a place');
});
test('what is under the fingers stays there while the picture gets closer, and nobody gets lost', () => {
  const f = FRAMES[1]!, e = facing([0, 0, 0], PITCH.ground, 1100), g = groundAt(120, 400, e, f)!, near = zoomed(e, 0.8, 120, 400, 0, f), [x, y] = project([g.x, 0, g.z], near, f); assert.ok(Math.hypot(x - 120, y - 400) < 12, `${x}, ${y}`);
  let q = e; for (let i = 0; i < 60; i++) q = kept(panned(q, 400, -300, f), 0, f); const [cx] = project([-HALF, 0, 0], q, f); assert.ok(cx > 0 && cx < f.width, 'the edge of the plot is still in sight'); for (let i = 0; i < 60; i++) q = zoomed(q, 1.5, 10, 10, 0, f); assert.ok(q.far <= everything(0, q.pitch, f).far * 1.09); for (let i = 0; i < 60; i++) q = zoomed(q, 0.5, 10, 10, 0, f); assert.ok(q.far > 300);
  assert.ok(fit([[0, 0, 0], [10, 0, 0]], 0.3, f).far > 0);
});
test('the view turns around what is in the middle, up to where the front of the house is still in sight', () => {
  for (const f of FRAMES) for (const e of [arrival(0, f), facing([60, 0, 80], PITCH.ground, 1100)]) {
    const p = pivot(e, f), [x, y, d] = project(p, e, f); let q = e; for (const [dx, dy] of [[40, 0], [30, 25], [-120, 10], [15, -40]] as const) { q = turned(q, p, dx, dy); const [u, v, w] = project(p, q, f); assert.ok(Math.hypot(u - x, v - y) < 0.01 && Math.abs(w - d) < 0.01, `${u}, ${v}, ${w}`); }
    assert.ok(q.yaw > 0 && turned(e, p, 50, 0).yaw < 0, 'the picture goes the way that one drags'); assert.ok(turned(e, p, 0, 50).pitch > e.pitch, 'down is to look from above');
    const most = turned(q, p, -9999, 9999), least = turned(q, p, 9999, -9999); assert.deepEqual([most.yaw, most.pitch, least.yaw, least.pitch], [TURN, HIGH, -TURN, LOW]);
    for (const t of [most, least]) { const k = kept(t, 0, f), at = project([-200, 0, 150], k, f), g = groundAt(at[0], at[1], k, f)!; assert.ok(Math.hypot(g.x + 200, g.z - 150) < 0.01, 'a dot and its place are still the same thing'); }
    for (const yaw of [-TURN, -0.3, 0, 0.3, TURN]) for (const pitch of [LOW, PITCH.home, 0.5, HIGH]) for (const far of [0, 900, 9999]) for (const level of [0, HOUSES.length - 1]) assert.ok(standing(kept({ u: 0, v: -9999, far, pitch, yaw }, level, f))[1] > 20, 'never under the ground');
    const all = everything(0, PITCH.ground, f, TURN); for (const c of [[-HALF, 0, -HALF], [HALF, 0, -HALF], [-HALF, 0, HALF], [HALF, 0, HALF]] as const) { const [u, v] = project(c, all, f); assert.ok(u >= f.x && u <= f.x + f.w && v >= f.y && v <= f.y + f.h, 'all of it fits also when it has turned'); }
  }
});
test('one points at what one sees', () => { const box = { x: 0, y: 0, z: 0, w: 40, h: 60, d: 40 }; assert.equal(into({ from: [0, 30, 100], to: [0, 0, -1] }, box), 80); assert.equal(into({ from: [0, 90, 100], to: [0, 0, -1] }, box), null); });
test('every server is inside of the house, without touching the next one', () => {
  HOUSES.forEach((h, level) => h.slots.forEach((n, floor) => { const r = rooms(level); for (let i = 0; i < n; i++) { const at = slotAt(level, floor, i); assert.ok(at.x - 19 >= r.left && at.x + 19 <= r.right, `${level}, ${floor}, ${i}`); assert.equal(at.y, floorAt(floor)); if (i) assert.ok(at.x - slotAt(level, floor, i - 1).x >= 38); } }));
});

/* ---------- The bit that walks around ---------- */
test('it walks without going through anything, also when something lands on it', () => {
  let p = newPlot(); const w = new Walker(p, new Rng(3)), check = () => { const free = open(p), c = Math.floor((w.z + HALF) / 40) * PLOT.cells + Math.floor((w.x + HALF) / 40); assert.ok(free[c], `${w.x}, ${w.z}`); }; let far = 0; const { x, z } = w;
  for (let i = 0; i < 3600; i++) { w.step(1 / 60); check(); far = Math.max(far, Math.hypot(w.x - x, w.z - z)); } assert.ok(far > 80, 'it goes somewhere');
  const free = open(p); for (let y = 0; y < PLOT.cells - 1; y++) for (let q = 0; q < PLOT.cells - 1; q++) { const r = act(p, { a: 'put', kind: 'windmill', floor: null, x: q, y, turn: 0 }); if (typeof r !== 'string') p = r.plot; } w.update(p); check(); assert.equal(route(new Uint8Array(free.length), 0, 5), null);
});

test('one leads it, it goes through nothing, and it is by itself again after a while', () => {
  const p = newPlot(), w = new Walker(p, new Rng(3)), free = open(p), on = () => free[Math.floor((w.z + HALF) / 40) * PLOT.cells + Math.floor((w.x + HALF) / 40)]; for (const [x, z] of [[1, 0], [0, 1], [-1, -1], [0, -1], [-1, 0], [1, -1]] as const) { w.push = { x, z }; for (let i = 0; i < 400; i++) { w.step(1 / 60); assert.ok(on(), `${w.x}, ${w.z}`); assert.ok(Math.abs(w.x) < HALF && Math.abs(w.z) < HALF); } } assert.ok(w.led);
  w.push = { x: 0, z: 0 }; const { x, z } = w; w.visit(0, 200); for (let i = 0; i < 120; i++) w.step(1 / 60); assert.deepEqual([w.x, w.z], [x, z], 'it waits for whoever leads it'); w.send(60, 100); for (let i = 0; i < 1200 && Math.hypot(w.x - 60, w.z - 100) > 30; i++) w.step(1 / 60); assert.ok(Math.hypot(w.x - 60, w.z - 100) <= 30); const at = [w.x, w.z]; for (let i = 0; i < 1800; i++) w.step(1 / 60); assert.ok(!w.led); assert.notDeepEqual([w.x, w.z], at);
});
test('the light goes with the clock, and changes forwards', () => {
  assert.deepEqual([9, 13, 19.8, 23, 3].map((n) => momentOf(lightAt(n))), ['day', 'day', 'sunset', 'night', 'night']); for (let i = 0; i < 96; i++) { const a = lightAt(i / 4), b = lightAt(((i + 1) / 4) % 24); assert.ok(a >= 0 && a < 1 && (b - a + 1) % 1 < 0.08, `${i / 4}`); } for (const m of MOMENTS) assert.equal(momentOf(LIGHT[m]), m); assert.ok(Math.abs(onwards(0.78, 0.12, 1) - 0.12) < 1e-9); assert.ok(onwards(0.78, 0.12, 0.3) > 0.78);
});

/* ---------- Keeping it ---------- */
const soon = () => new Promise((r) => setTimeout(r, 0));
test('without an account one can build with tokens that are not real, by the same rules', async () => {
  let now = 0; const { keeper, purse } = trial(() => now), s = new PlotStore(keeper, purse, () => now); assert.equal(await s.load(), null); assert.equal(s.tokens, PLOT.trial);
  const first = s.ready; assert.ok(first > 0); assert.equal(s.collect(), first); assert.equal(s.tokens, PLOT.trial + first); assert.equal(s.collect(), 0, 'not twice'); await soon(); assert.equal(s.tokens, PLOT.trial + first); assert.equal(s.ready, 0); now += 86_400; assert.equal(s.ready, first, 'a day later there is as much again');
  assert.ok(s.build([{ a: 'put', kind: 'solar', floor: null, x: 4, y: 6, turn: 0 }])); assert.equal(s.tokens, PLOT.trial + first - THINGS.solar.price, 'it shows at once'); assert.ok(!s.build([{ a: 'put', kind: 'reactor', floor: null, x: 11, y: 6, turn: 0 }]), 'not with more than there is'); assert.ok(!s.build([{ a: 'put', kind: 'solar', floor: null, x: 4, y: 6, turn: 0 }]), 'nor on top of something'); await soon(); assert.ok(!s.busy); assert.equal(s.plot!.things.length, 21);
});
/** A server that does what it is told, in order, and can refuse. */
function far() {
  /** How much later it is there. */
  const clock = { late: 0 }, now = () => Date.now() + clock.late; let plot = newPlot(), tokens = 5000; const refuse: ApiError[] = [], asked: PlotAction[] = [], state = (): Result<PlotState & { profile: any }> => ({ ok: true, value: { plot, waiting: 0, now: now(), profile: { tokens } } }); let shown = tokens;
  const keeper: Keeper = { load: async () => state(), collect: async () => ({ ok: false, error: 'offline' }), build: async (o, cost) => { await soon(); asked.push(o); const e = refuse.shift(); if (e) return { ok: false, error: e }; const r = act(plot, o, now()); if (typeof r === 'string') return { ok: false, error: r }; if (r.cost !== cost) return { ok: false, error: 'new_price' }; plot = r.plot; tokens -= r.cost; return state(); } };
  return { store: new PlotStore(keeper, { tokens: () => shown, take: (p) => { shown = p.tokens; } }), refuse, asked, set late(n: number) { clock.late = n; }, get late() { return clock.late; }, get plot() { return plot; }, get tokens() { return tokens; }, other(o: PlotAction) { plot = go(plot, o); } };
}
const done = async (s: PlotStore) => { for (let i = 0; i < 50 && s.busy; i++) await soon(); assert.ok(!s.busy); };
test('nothing is sold at a price other than the one that was shown, and the clock is that of the server', async () => {
  const f = far(), s = f.store, said: (ApiError | null)[] = []; await s.load(); assert.ok(s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }], THINGS.lamp.price)); await done(s); s.onChange = (e) => said.push(e); const { id } = s.plot!.things.at(-1)!;
  assert.ok(!s.build([{ a: 'sell', id }], -saleOf('lamp')), 'half was shown, and all of it comes back'); assert.deepEqual(said, ['new_price']); assert.ok(s.plot!.things.some((t) => t.id === id)); assert.ok(s.build([{ a: 'sell', id }], -THINGS.lamp.price)); await done(s); assert.equal(s.tokens, 5000);
  f.late = 11 * 60_000; await s.load(); assert.ok(Math.abs(s.time - Date.now() - f.late) < 1000); s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }]); await done(s); const it = s.plot!.things.at(-1)!; assert.ok(s.build([{ a: 'sell', id: it.id }], -THINGS.lamp.price)); await done(s); assert.equal(s.tokens, 5000, 'with a clock eleven minutes off all of it comes back too');
});
test('a server in the place of another goes and comes back as if nothing had happened', async () => {
  const f = far(), s = f.store; await s.load(); s.build([{ a: 'put', kind: 'rack', floor: 0, x: 1, y: 0, turn: 0 }]); await done(s); const before = s.plot!.things, d = attempt(s.plot!, { kind: 'blade' }, { floor: 0, x: 1, y: 0, turn: 0 }, s.time); assert.ok(typeof d !== 'string'); assert.deepEqual([d.actions[0]!.a, d.cost], ['swap', THINGS.blade.price - THINGS.rack.price]); assert.ok(s.build(d.actions, d.cost)); await done(s); assert.equal(s.plot!.things.find((t) => t.id === d.id)!.kind, 'blade'); s.build([{ a: 'sell', id: d.id }]); await done(s); assert.deepEqual(s.plot!.things.map((t) => [t.id, t.kind]), before.map((t) => [t.id, t.kind])); assert.equal(s.tokens, 5000 - THINGS.rack.price);
});
test('several things in a row show at once and are sent one by one', async () => {
  const f = far(), s = f.store; await s.load(); s.build([{ a: 'put', kind: 'solar', floor: null, x: 4, y: 6, turn: 0 }]); s.build([{ a: 'move', id: 21, floor: null, x: 12, y: 6, turn: 0 }]); s.build([{ a: 'sell', id: 1 }, { a: 'put', kind: 'rack', floor: 0, x: 0, y: 0, turn: 0 }]); const left = 5000 - THINGS.solar.price - THINGS.rack.price; assert.equal(s.tokens, left, 'the first computer gives nothing back'); assert.equal(f.asked.length, 0);
  await done(s); assert.deepEqual(f.asked.map((a) => a.a), ['put', 'move', 'sell', 'put']); assert.deepEqual(s.plot, f.plot); assert.deepEqual([s.tokens, f.tokens], [left, left]);
});
test('what is refused goes away with what came after it, and says why once', async () => {
  const f = far(), s = f.store, said: (ApiError | null)[] = []; await s.load(); s.onChange = (e) => said.push(e); f.other({ a: 'put', kind: 'pond', floor: null, x: 3, y: 5, turn: 0 }); s.build([{ a: 'put', kind: 'solar', floor: null, x: 4, y: 6, turn: 0 }]); s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }]); await done(s);
  assert.deepEqual(said.filter(Boolean), ['taken']); assert.deepEqual(s.plot, f.plot, 'the plot of the other tab'); assert.equal(s.tokens, 5000); assert.equal(f.asked.length, 1); f.refuse.push('offline'); s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }]); await done(s); assert.equal(said.at(-1), 'offline'); assert.equal(s.tokens, 5000); assert.ok(s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }]), 'and one can go on'); await done(s); assert.equal(s.tokens, 5000 - THINGS.lamp.price);
});
test('an answer that comes after signing out is nobody\'s', async () => { const f = far(), s = f.store; await s.load(); s.build([{ a: 'put', kind: 'lamp', floor: null, x: 11, y: 9, turn: 0 }]); s.forget(); for (let i = 0; i < 5; i++) await soon(); assert.equal(s.plot, null); assert.equal(s.tokens, 5000); });

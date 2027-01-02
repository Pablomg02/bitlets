import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILDING, MONUMENT_IDS, SAMPLE_MONUMENT, SEATS, THING_IDS, type MonumentState, act, balanceOf, neighbourAt, newPlot, CITY, plotOf, seen, thingOf, type CityState, type Plot } from '@bitlets/shared';
import * as THREE from 'three';
import { Lens, glide, hop, type Stand } from '../src/city/camera.ts';
import { simple } from '../src/city/far.ts';
import { Pieces, assemble } from '../src/city/home.ts';
import { join, lightOn } from '../src/city/join.ts';
import { heights } from '../src/city/land.ts';
import { DEEP, GAP, SITES, TERRACES, beside, nearest, picked } from '../src/city/layout.ts';
import { Lodging, type Desk, type Told } from '../src/city/lodging.ts';
import { PEAK, PLACES, heightOf, raise, raisedOf, raisedUnder } from '../src/city/monuments.ts';
import { alike, homeOf, homesOf, isLived, pretend, type Home, type Lived } from '../src/city/people.ts';
import { CityWorld } from '../src/city/world.ts';
import type { Result } from '../src/net/api.ts';
import { project, ray, type Frame } from '../src/plot/camera.ts';
import { HALF, topOf } from '../src/plot/layout.ts';
import type { Piece } from '../src/plot/kit.ts';
import { built, trial } from '../src/plot/trial.ts';
import { build } from '../src/plot/things.ts';

const LIVING: Frame[] = [[1280, 720], [1920, 1080], [844, 390], [568, 320]].map(([width, height]) => ({ width: width!, height: height!, x: 0, y: 50, w: width!, h: height! - 130 })), STANDING: Frame[] = [[390, 844], [320, 568]].map(([width, height]) => ({ width: width!, height: height!, x: 0, y: 50, w: width!, h: height! - 200 })), FRAMES = [...LIVING, ...STANDING];
const TOWERS = Array.from({ length: SEATS }, () => 6), MIXED = Array.from({ length: SEATS }, (_, i) => i % 7), HILL: Stand = { x: 0, row: 0, k: 0, up: 0.4 }, at = (seat: number, k = 1): Stand => ({ x: SITES[seat]!.x, row: SITES[seat]!.row, k, up: 0.4 });
const run = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } }, triangles = (p: Piece) => Object.values(p.layers).reduce((n, g) => n + g.attributes.position!.count / 3, 0);

/* ---------- Where things are ---------- */
test('from afar all the plots are in sight, and no tower hides the house behind it', () => {
  for (const f of LIVING) {
    const lens = new Lens(TOWERS, f), eye = lens.eye(HILL); assert.equal(lens.least, 0);
    for (const { x, y, z } of SITES) for (const dx of [-HALF, HALF]) for (const dz of [-HALF, HALF]) { const [u, v] = project([x + dx, y, z + dz], eye, f); assert.ok(u >= -1 && u <= f.width + 1 && v >= f.y - 1 && v <= f.y + f.h + 1, `${f.width}: ${u}, ${v}`); }
    for (const a of SITES) for (const b of SITES) if (b.row > a.row) { const roof = project([a.x, a.y + topOf(6), a.z - 100], eye, f), door = project([b.x, b.y, b.z - 120], eye, f), side = Math.abs(project([a.x + 170, a.y, a.z - 120], eye, f)[0] - roof[0]) * 2; if (Math.abs(roof[0] - door[0]) < side) assert.ok(roof[1] > door[1], `${a.seat} hides ${b.seat} at ${f.width}`); }
  }
});
test('on a phone that stands one starts closer, can still see it all, and gets to both ends', () => {
  for (const f of STANDING) {
    const lens = new Lens(MIXED, f); assert.equal(lens.least, -1); const all = lens.eye({ ...HILL, k: -1 }); for (const { x, y, z } of SITES) for (const dx of [-HALF, HALF]) { const [u] = project([x + dx, y, z], all, f); assert.ok(u >= -1 && u <= f.width + 1); } assert.ok(lens.scale(HILL) > lens.scale({ ...HILL, k: -1 }) * 1.15); assert.ok(lens.scale(HILL) * GAP > 91, 'names fit');
    for (const s of SITES) { const eye = lens.eye(lens.kept({ ...HILL, x: s.x })), [u] = project([s.x, s.y, s.z], eye, f); assert.ok(u > 0 && u < f.width, `${s.seat} is out of reach`); }
  }
});
test('in the street the house in front is all in sight, whatever its size', () => {
  for (const f of FRAMES) for (const houses of [TOWERS, MIXED]) { const lens = new Lens(houses, f); for (const { seat, x, y, z } of SITES) { const eye = lens.eye(at(seat)), roof = project([x, y + topOf(houses[seat]!), z - 200], eye, f), step = project([x, y, z + HALF], eye, f); assert.ok(roof[1] > f.y && roof[1] < step[1] && step[1] < f.y + f.h + 1, `${seat} at ${f.width}`); assert.ok(Math.abs(roof[0] - f.width / 2) < 2); } }
});
test('coming closer is one movement: always closer, and the house goes straight to the middle', () => {
  for (const f of FRAMES) for (const seat of [0, 6, 13]) {
    const lens = new Lens(MIXED, f), { x, y, z } = SITES[seat]!, start = project([x, y + 60, z - 100], lens.eye(at(seat, 0)), f), end = project([x, y + 60, z - 100], lens.eye(at(seat)), f); let far = Infinity, before = 0; const long = Math.hypot(end[0] - start[0], end[1] - start[1]);
    for (let k = 0; k <= 1.001; k += 0.05) { const s = at(seat, Math.min(1, k)), [u, v] = project([x, y + 60, z - 100], lens.eye(s), f), d = lens.distance(s); assert.ok(d < far + 0.01); far = d; const along = Math.hypot(u - start[0], v - start[1]); assert.ok(along >= before - 6, 'it never goes back'); before = along; if (long > 40) { const off = Math.abs((u - start[0]) * (end[1] - start[1]) - (v - start[1]) * (end[0] - start[0])) / long; assert.ok(off < long * 0.2 + 12, `${f.width} ${seat} ${k}: ${off} of ${long}`); } }
  }
});
test('one can say how much closer, and nobody leaves the city', () => {
  const lens = new Lens(MIXED, FRAMES[0]!), s = at(5, 0.4), k = s.k + lens.closer(1.2, s); assert.ok(Math.abs(lens.distance(s) / lens.distance({ ...s, k }) - 1.2) < 0.02); const out = lens.kept({ x: 99_999, row: 9, k: 7, up: 4 }); assert.deepEqual([out.x, out.row, out.up], [TERRACES[2]!.last, 2, 1]); assert.ok(out.k < 2); assert.equal(lens.kept({ ...HILL, k: -3 }).k, 0);
});
test('it moves with weight, stops where it should and only rises on a long way', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 15]) { let v = 0, s = 0, most = 0; for (let t = 0; t < 4; t += dt) { [v, s] = glide(v, 100, s, 0.42, dt); most = Math.max(most, v); } assert.ok(Math.abs(v - 100) < 0.1 && most < 100.5, `${dt}: ${v}, ${most}`); } assert.equal(hop(GAP, 0), 0); assert.ok(hop(GAP * 4, 0) > 0.5 && hop(GAP * 4, 0) <= 0.8);
});
test('the arrows go from house to house, and a press finds the one under it', () => {
  assert.equal(beside(0, -1, 0), null); assert.equal(beside(0, 1, 0), 1); assert.equal(beside(13, 0, 1), null); for (const s of SITES) { const up = beside(s.seat, 0, 1); if (up !== null) assert.ok(SITES[up]!.row === s.row + 1 && Math.abs(SITES[up]!.x - s.x) <= GAP); assert.equal(nearest(s.row, s.x + 90).seat, s.seat); }
  const f = FRAMES[0]!, lens = new Lens(MIXED, f), eye = lens.eye(HILL); for (const { seat, x, y, z } of SITES) { const [u, v] = project([x, y + 40, z - 120], eye, f); assert.equal(picked(ray(u, v, eye, f), MIXED), seat); } assert.equal(picked(ray(640, 55, eye, f), MIXED), null);
});
test('the hill never comes through a street or a garden', () => {
  const h = heights(); for (const { left, right, y, z } of TERRACES) for (let x = left + 10; x < right - 10; x += 90) for (let d = -HALF - 250; d < HALF + 150; d += 60) assert.ok(h(x, z + d) < y - 20, `${x}, ${z + d}`); assert.ok(h(5000, -DEEP) < -100, 'it ends in the sea');
});

/* ---------- Who lives there ---------- */
const NOW = Date.UTC(2027, 0, 15), LOOK = { shape: 'ball', color: 0, eyes: 'dots', hat: 'none' } as const;
test('each seat has a person, oneself or a bot, and bots say that they are', () => {
  const plot = newPlot(), other = act(newPlot(), { a: 'grow' }) as { plot: Plot }, city: Lived = { city: 3, seat: 4, shown: true, now: NOW, people: [{ seat: 4, name: 'Old', look: LOOK, plot: seen(newPlot()) }, { seat: 9, name: 'Marta', look: LOOK, plot: seen(other.plot) }] }, homes = homesOf(city, { name: 'Ana', look: LOOK, plot });
  assert.equal(homes.length, SEATS); assert.deepEqual(homes.filter((o) => !o.bot).map((o) => [o.seat, o.name, o.own]), [[4, 'Ana', true], [9, 'Marta', false]]); assert.equal(homes[4]!.plot, plot, 'as it is now, and not as the server had it'); assert.equal(homes[9]!.plot.house, 1); const bot = neighbourAt(3, 0, NOW); assert.deepEqual([homes[0]!.name, homes[0]!.compute], [bot.name, balanceOf(plotOf(bot)).compute]);
});
test('whoever has no seat sees a city with bots only, and their own plot in it', () => {
  const none: CityState = { city: null, seat: null, shown: true, people: [], now: NOW }; assert.ok(!isLived(none) && !isLived(null)); const city = pretend(none.now), homes = homesOf(city, { name: '', look: LOOK, plot: newPlot() }); assert.ok(isLived(city)); assert.equal(homes.filter((o) => o.own).length, 1); assert.ok(homes.every((o) => o.own !== o.bot));
});

/* ---------- What it is made of ---------- */
test('everything has a simple version of the same size, with far fewer triangles', () => {
  for (const kind of THING_IDS) {
    const near = build(kind, true, 1), far = simple(kind, true, 1), dear = thingOf(kind).price >= 2000 && !thingOf(kind).inside, a = near.layers.solid!, b = far.layers.solid!; a.computeBoundingBox(); b.computeBoundingBox(); const p = a.boundingBox!.getSize(new THREE.Vector3()), q = b.boundingBox!.getSize(new THREE.Vector3());
    if (!dear) assert.ok(triangles(far) <= Math.max(16, triangles(near) * 0.6), `${kind}: ${triangles(far)} of ${triangles(near)}`); assert.ok(Math.abs(p.x - q.x) < 16 && Math.abs(p.y - q.y) < 16 && Math.abs(p.z - q.z) < 26, `${kind}: ${p.toArray().map(Math.round)} and ${q.toArray().map(Math.round)}`); assert.equal(!!far.layers.glow || !!far.layers.blinkA || !!far.layers.blinkB || !!far.layers.blinkC || kind === 'windmill' || kind === 'solar', !!near.layers.glow || !!near.layers.blinkA || !!near.layers.blinkB || !!near.layers.blinkC || kind === 'windmill' || kind === 'solar', `${kind} shines`);
  }
});
test('the whole hill stays light', () => {
  const pieces = new Pieces(); let far = 0, most = 0; for (const o of homesOf({ ...pretend(NOW), city: 3 }, { name: '', look: LOOK, plot: newPlot() })) { const { solid, lights } = run(assemble(o, false, pieces)), n = (solid.attributes.position!.count + (lights?.attributes.position!.count ?? 0)) / 3; far += n; most = Math.max(most, n); } assert.ok(far < 75_000, `${far} triangles`); assert.ok(most < 10_000, `${most} in one plot`);
});
test('lamps light what is close and looks at them, warm or cold', () => {
  const lamp = { x: 0, y: 50, z: 0, far: 200, power: 1 }; assert.ok(lightOn([lamp], 0, 0, 0, 0, 1, 0) > 0.7); assert.ok(lightOn([lamp], 0, 0, 0, 0, -1, 0) === 0, 'not from behind'); assert.equal(lightOn([lamp], 500, 0, 0, 0, 1, 0), 0); assert.ok(lightOn([{ ...lamp, cold: true }], 0, 0, 0, 0, 1, 0) < -0.7);
  const g = build('path', true, 0).layers.solid!, tone = (lamps?: (typeof lamp)[]) => (run(join([{ g, m: new THREE.Matrix4(), ...(lamps ? { lamps } : {}) }])).attributes.color as THREE.BufferAttribute).array; assert.ok([...tone()].filter((_, i) => i % 4 === 3).every((v) => v === 128), 'in the dark, nothing'); assert.ok([...tone([lamp])].filter((_, i) => i % 4 === 3).some((v) => v > 200));
});

/* ---------- What they build together ---------- */
const works = (n: number, percent: number): MonumentState => ({ n, percent, own: 0, people: [], past: MONUMENT_IDS.slice(0, n).map(() => ({ people: [], own: false })) });
test('the one that grows is in the middle, and each kind that is finished has a place, however many there have been', () => {
  assert.deepEqual(raisedOf(works(0, 5)), [{ id: 'rocket', place: 0, stage: 0, stars: 0 }]); assert.deepEqual(raisedOf(works(1, 45)).map((o) => [o.id, o.place, o.stage, o.stars]), [['worm', 0, 2, 0], ['rocket', 1, BUILDING.stages, 1]]); assert.equal(raisedOf(works(1, 100))[0]!.stage, BUILDING.stages - 1, 'until it opens');
  const many = raisedOf(works(50, 10)); assert.equal(many.length, MONUMENT_IDS.length + 1); assert.equal(new Set(many.map((o) => o.place)).size, many.length); assert.equal(many.slice(1).reduce((k, o) => k + o.stars, 0), 50); assert.ok(PLACES.length > MONUMENT_IDS.length);
  for (const x of PLACES) for (const s of SITES.filter((o) => o.row === TERRACES.length - 1)) assert.ok(Math.abs(s.x - x) > GAP * 0.45, 'never behind a house');
});
test('from afar they are in sight, from close the one in front fits, and a press finds it', () => {
  const list = raisedOf(works(5, 90)); for (const f of FRAMES) {
    const lens = new Lens(TOWERS, f), hill = lens.eye(HILL), top = project([PLACES[0]!, PEAK.y + heightOf(list[0]!), PEAK.z], hill, f); assert.ok(top[0] > 0 && top[0] < f.width && top[1] > 0 && top[1] < f.y + f.h, `${f.width}: ${top}`);
    for (const [i, o] of list.entries()) { const x = PLACES[o.place]!, eye = lens.eye(lens.kept({ ...HILL, x, peak: 1 })), [u, high] = project([x, PEAK.y + heightOf(o), PEAK.z], eye, f), low = project([x, PEAK.y + 60, PEAK.z + 150], eye, f), [a, b] = project([x, PEAK.y + 200, PEAK.z], eye, f); assert.ok(Math.abs(u - f.width / 2) < 2 && high > f.y && low[1] < f.y + f.h, `${o.id} at ${f.width}: ${high} to ${low[1]}`); assert.equal(raisedUnder(ray(a, b, eye, f), list), i); }
  }
  const f = FRAMES[0]!, lens = new Lens(TOWERS, f); assert.deepEqual(lens.eye({ ...HILL, peak: 0 }), lens.eye(HILL)); assert.ok(lens.kept({ ...HILL, x: 99_999, peak: 1 }).x === Math.max(...PLACES));
});
test('all of them together are light, at every stage', () => {
  for (let n = 0; n <= 3; n++) for (let p = 0; p < 100; p += 20) { const { solid, lights } = run(raise(raisedOf(works(n, p)))), k = (solid.attributes.position!.count + (lights?.attributes.position!.count ?? 0)) / 3; assert.ok(k < 2600 * (n + 1), `${k} triangles with ${n} and ${p}%`); solid.computeBoundingBox(); assert.ok(solid.boundingBox!.min.y > PEAK.y - 30); }
});

/* ---------- Being seen, or not ---------- */
/** A server that does what it is asked, whether or not its answer arrives. */
function office(name = 'Ana') {
  const o = { signed: name, name, seat: null as number | null, shown: true, asked: [] as string[], /** What happens to the next answers. */ next: [] as ('lost' | 'never' | 'slow_down')[], now: 0, gate: null as Promise<void> | null }, state = (): Told => ({ name: o.signed, city: o.seat === null ? null : 1, seat: o.seat, shown: o.shown, people: [], now: NOW });
  const answer = async <T>(what: string, act: () => T): Promise<Result<T>> => { o.asked.push(what); const how = o.next.shift(); if (o.gate) await o.gate; if (how === 'slow_down') return { ok: false, error: 'slow_down' }; if (how === 'never') return { ok: false, error: 'offline' }; const value = act(); return how === 'lost' ? { ok: false, error: 'offline' } : { ok: true, value }; }, mine = async <T>(what: string, as: string, act: () => T): Promise<Result<T>> => (as === o.signed ? answer(what, act) : (o.asked.push(what), { ok: false, error: 'other_account' }));
  const desk: Desk = { city: () => answer('look', state), moveIn: (as) => mine('enter', as, () => { o.seat = 4; return state(); }), show: (shown, as) => mine('show', as, () => ({ shown: (o.shown = shown) })) }; return Object.assign(o, { lodging: new Lodging(desk, () => o.name, () => o.now) });
}
test('an answer that is lost is never taken for a no: the server is asked again', async () => {
  const o = office(), { lodging } = o; assert.equal(await lodging.look(0), null); assert.equal(lodging.state!.seat, null); o.next = ['lost']; assert.equal(await lodging.moveIn(), null); assert.equal(lodging.state!.seat, 4); assert.deepEqual(o.asked, ['look', 'enter', 'look']);
  o.next = ['lost']; assert.equal(await lodging.show(false), null); assert.equal(lodging.state!.shown, false); o.next = ['never']; assert.equal(await lodging.show(true), 'offline', 'it did not get there, and one can say so'); assert.equal(lodging.state!.shown, false);
});
test('while nobody knows, it says that it is not known', async () => {
  const o = office(), { lodging } = o; o.seat = 4; await lodging.look(0); o.next = ['lost', 'lost']; assert.equal(await lodging.show(false), 'unknown'); assert.equal(lodging.state, null); assert.equal(await lodging.look(60_000), null, 'and the next time it asks, however soon'); assert.equal(lodging.state!.shown, false);
  let open = () => {}; o.gate = new Promise((r) => { open = r; }); const on = lodging.show(true); await Promise.resolve(); await Promise.resolve(); assert.equal(lodging.state, null, 'neither on its way'); const after = lodging.look(60_000); open(); assert.deepEqual([await on, await after], [null, null]); assert.equal(lodging.state!.shown, true); assert.equal(o.asked.at(-1), 'show', 'nor does a question overtake it');
});
test('a refusal changes nothing, and what is known is asked again when it is old', async () => {
  const o = office(), { lodging } = o; o.seat = 4; await lodging.look(0); o.next = ['slow_down']; assert.equal(await lodging.show(false), 'slow_down'); assert.deepEqual([lodging.state!.shown, o.shown], [true, true]); await lodging.look(60_000); assert.deepEqual(o.asked, ['look', 'show']); o.now += 60_000; o.shown = false; await lodging.look(60_000); assert.equal(lodging.state!.shown, false, 'also what another tab has changed'); o.now += 60_000; o.next = ['slow_down']; assert.equal(await lodging.look(60_000), 'slow_down'); assert.equal(lodging.state, null);
});
test('the page of one account never takes the city of another as its own, nor changes it', async () => {
  const o = office(), { lodging } = o; o.seat = 4; await lodging.look(0); o.signed = 'Luis'; for (const what of [() => lodging.show(false), () => lodging.moveIn(), () => lodging.look(0)]) { assert.equal(await what(), 'other_account'); assert.equal(lodging.state, null); } assert.equal(o.shown, true);
  // What was on its way when the account changed is about nobody.
  o.signed = 'Ana'; let open = () => {}; o.gate = new Promise((r) => { open = r; }); const late = lodging.look(0); await Promise.resolve(); lodging.forget(); open(); assert.equal(await late, 'unknown'); assert.equal(lodging.state, null);
});
test('a guest who has built something would lose it', async () => {
  const { keeper } = trial(); assert.equal(built(null), false); const r = await keeper.load(); assert.ok(r.ok && !built(r.value.plot)); const s = await keeper.build({ a: 'put', kind: 'path', floor: null, x: 5, y: 9, turn: 0 }, 10); assert.ok(s.ok && built(s.value.plot));
});

/* ---------- While one looks ---------- */
const drawn = (homes: Home[], raised = raisedOf(SAMPLE_MONUMENT)) => { const world = new CityWorld(homes, 1, FRAMES[0]!, 512, raised), renderer = { domElement: new EventTarget(), render() {} } as unknown as THREE.WebGLRenderer; world.sky = 0.12; while (!world.whole) world.prepare(1000); const go = (seconds: number) => { for (let i = 0; i < seconds * 30; i++) { world.prepare(4); world.draw(renderer, i / 30, 1 / 30); } }; go(3); return { world, renderer, go }; };
test('a bot that moves out makes way for the next one, and nothing else moves', () => {
  // A moment in which exactly one of them leaves.
  const self = { name: '', look: LOOK, plot: newPlot() }, DAY = 86_400_000, names = (now: number) => homesOf(pretend(now), self).map((o) => o.name).join(); let day = NOW; while (names(day) === names(day + DAY)) day += DAY; let a = day, b = day + DAY; while (b - a > 60_000) { const m = Math.floor((a + b) / 2); if (names(m) === names(day)) a = m; else b = m; }
  const { world, go } = drawn(homesOf(pretend(a), self)), before = [...world.homes], changed: number[] = [], sign = world.sign(1), eye = JSON.stringify(world.now); world.onChange = (s) => changed.push(s); world.renew((s) => homeOf(pretend(b), self, s)); go(3);
  const moved = before.filter((o, i) => o.name !== world.homes[i]!.name).map((o) => o.seat); assert.equal(moved.length, 1); assert.ok(changed.includes(moved[0]!)); assert.ok(world.homes[moved[0]!]!.plot.house <= 1, 'and starts from nothing'); for (const [i, o] of before.entries()) assert.equal(world.homes[i] === o, !changed.includes(i), 'the rest are not even built again'); assert.equal(JSON.stringify(world.now), eye); assert.ok(Math.abs(world.sign(1)[0] - sign[0]) < 1); world.dispose();
});
test('a neighbour who hides turns into a bot while one is in front, and comes back', () => {
  const self = { name: 'Ana', look: LOOK, plot: newPlot() }, marta = { seat: 2, name: 'Marta', look: LOOK, plot: seen(plotOf(neighbourAt(9, 3, NOW + CITY.stay[1] * 1e7))) }, city: Lived = { city: 3, seat: 1, shown: true, now: NOW, people: [marta] }, { world, go } = drawn(homesOf(city, self)); world.go({ x: SITES[2]!.x, row: 0, k: 1 }, true); go(1); let n = 0; world.onChange = () => n++; world.renew((s) => homeOf(city, self, s)); go(1); assert.equal(n, 0, 'nothing has changed');
  const x = world.sign(2)[0]; world.renew((s) => homeOf({ ...city, people: [] }, self, s)); go(3); assert.deepEqual([world.homes[2]!.bot, n], [true, 1]); assert.ok(Math.abs(world.sign(2)[0] - x) < 1); world.renew((s) => homeOf(city, self, s)); go(3); assert.ok(alike(world.homes[2]!, homeOf(city, self, 2)) && world.homes[2]!.name === 'Marta'); world.dispose();
});
test('what they build changes while one looks at it, only when there is something new, and leaves nothing behind', () => {
  const self = { name: '', look: LOOK, plot: newPlot() }, { world, go } = drawn(homesOf(pretend(NOW), self), raisedOf(works(0, 30))), who = (s: number) => homeOf(pretend(NOW), self, s), things = world.scene.children.length; let n = 0; world.onRaised = () => n++;
  world.go({ peak: 1, x: PLACES[0]! }); go(4); const eye = JSON.stringify(world.now), [x] = world.raisedSign(0); assert.ok(Math.abs(x - FRAMES[0]!.width / 2) < 2); assert.equal(world.raisedAt(x, 300), 0); world.renew(who, raisedOf(works(0, 31))); go(2); assert.equal(n, 0, 'the same stage');
  world.renew(who, raisedOf(works(1, 0))); go(3); assert.deepEqual([n, world.raised.length, world.scene.children.length, JSON.stringify(world.now)], [1, 2, things, eye]); world.go({ peak: 0, k: 1, ...SITES[3]! }); go(4); assert.equal(world.now.peak, 0); world.dispose();
});
test('the shadows are drawn again when the graphics card has forgotten them, and only then', () => {
  const { world, renderer, go } = drawn(homesOf(pretend(NOW), { name: '', look: LOOK, plot: newPlot() })), light = world.scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!; light.shadow.needsUpdate = false; go(0.5); assert.equal(light.shadow.needsUpdate, false); renderer.domElement.dispatchEvent(new Event('webglcontextrestored')); go(0.1); assert.equal(light.shadow.needsUpdate, true); world.dispose();
});

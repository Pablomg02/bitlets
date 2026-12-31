import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEATS, THING_IDS, act, balanceOf, neighbourAt, newPlot, plotOf, seen, thingOf, type CityState, type Plot } from '@bitlets/shared';
import * as THREE from 'three';
import { Lens, glide, hop, type Stand } from '../src/city/camera.ts';
import { simple } from '../src/city/far.ts';
import { Pieces, assemble } from '../src/city/home.ts';
import { join, lightOn } from '../src/city/join.ts';
import { heights } from '../src/city/land.ts';
import { DEEP, GAP, SITES, TERRACES, beside, nearest, picked } from '../src/city/layout.ts';
import { homesOf, isLived, pretend, type Lived } from '../src/city/people.ts';
import { project, ray, type Frame } from '../src/plot/camera.ts';
import { HALF, topOf } from '../src/plot/layout.ts';
import type { Piece } from '../src/plot/kit.ts';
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
    const lens = new Lens(MIXED, f); assert.equal(lens.least, -1); const all = lens.eye({ ...HILL, k: -1 }); for (const { x, y, z } of SITES) for (const dx of [-HALF, HALF]) { const [u] = project([x + dx, y, z], all, f); assert.ok(u >= -1 && u <= f.width + 1); } assert.ok(lens.scale(HILL) > lens.scale({ ...HILL, k: -1 }) * 1.3);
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

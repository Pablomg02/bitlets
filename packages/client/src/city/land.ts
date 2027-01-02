/** The hillside: terraces with their streets, walls and stairs, the hill around, the beach, the sea and the lighthouse. Nothing of it ever changes, except what floats. In small steps, so that the page never stops. */
import * as THREE from 'three';
import { Rng, clamp, lerp } from '@bitlets/shared';
import { Mesher, mix } from '../render/geometry.ts';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, type Piece } from '../plot/kit.ts';
import { HALF } from '../plot/layout.ts';
import { build } from '../plot/things.ts';
import { leafy } from './far.ts';
import { array, glimmer, join, type Lamp, type Part } from './join.ts';
import { DEEP, FRONT, GAP, LIGHTHOUSE, SEA, STEP, TERRACES, lampsOf, type Terrace } from './layout.ts';

type V = readonly [number, number, number];
type Shape = THREE.BufferGeometry;
/** Who puts each part in the picture. */
export interface Land { solid(g: Shape): void; sea(g: Shape): void; lights(g: Shape): void; wire(g: Shape): void; glints(g: Shape): void; /** What moves by itself. */ clouds(g: Shape): void; boats(g: Shape): void; beam(g: Shape): void }
const HERE = new THREE.Matrix4(), WALL = 34, TAU = Math.PI * 2, at = (x: number, y: number, z: number, s = 1) => new THREE.Matrix4().makeScale(s, s, s).setPosition(x, y, z);
const flat = (m: Mesher, x0: number, z0: number, x1: number, z1: number, y: number, tint: string, jitter = 0.02) => m.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], tint, jitter);
const face = (m: Mesher, x0: number, x1: number, y0: number, y1: number, z: number, tint: string, jitter = 0.02) => m.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], tint, jitter);
const streetLamps = (o: Terrace): Lamp[] => lampsOf(o).map((x) => ({ x, y: o.y + 66, z: o.z + FRONT.far, far: 300, power: 1 }));
/** And lanterns on the wall behind each street, over the gardens. */
const wallLamps = (o: Terrace): Lamp[] => { const l: Lamp[] = []; for (let x = o.left + GAP * 0.36; x < o.right - 60; x += GAP / 2) l.push({ x, y: o.y - 175, z: o.z + FRONT.edge + 66, far: 300, power: 0.85 }); return l; };
/** Where the stairs up from a terrace are: between two plots of it. */
const STAIRS: readonly (readonly number[])[] = [[0, 2], [1, 3], []];

/** The wall that holds a terrace, in facets like a rock that somebody has cut, wider at its foot. */
function wall(m: Mesher, o: Terrace, foot: number, rng: Rng) {
  const n = Math.round((o.right - o.left) / 120), rows = Math.max(1, Math.round((o.y - 14 - foot) / 115)), p: V[][] = [];
  for (let j = 0; j <= rows; j++) { const k = j / rows, loose = j && j < rows ? 1 : 0; p.push(Array.from({ length: n + 1 }, (_, i): V => [lerp(o.left, o.right, i / n) + loose * rng.range(-26, 26), lerp(foot, o.y - 14, k) + loose * rng.range(-20, 20), o.z + FRONT.edge + WALL * (1 - k) + loose * rng.range(-4, 20)])); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [p[j]![i]!, p[j]![i + 1]!, p[j + 1]![i + 1]!, p[j + 1]![i]!], tint = () => mix(mix('#d8b79c', '#f0dcc0', (j + 0.5) / rows), '#c9a08c', rng.next() * 0.32), moss = (tint: string) => (rng.next() < (j === rows - 1 ? 0.3 : j ? 0.06 : 0.42) ? mix(tint, '#8fcfa2', 0.4 + rng.next() * 0.35) : tint); if ((i + j) % 2) m.tri(a, b, c, moss(tint()), 0.03).tri(a, c, d, moss(tint()), 0.03); else m.tri(a, b, d, moss(tint()), 0.03).tri(b, c, d, moss(tint()), 0.03); }
}
/** Two flights that go back over themselves, against the wall behind a terrace. */
function stairs(m: Mesher, x: number, low: number, z: number, high: number) {
  const n = 12, half = (high - low) / 2, step = half / n, run = 20;
  for (const [f, way] of [[0, 1], [1, -1]] as const) for (let i = 0; i < n; i++) {
    const a = x + way * (-n / 2 + i) * run, y = low + f * half + (i + 1) * step, front = f ? z + 20 : z + 48, back = front - 28, x0 = Math.min(a, a + way * run), x1 = Math.max(a, a + way * run); flat(m, x0, back, x1, front, y, i % 2 ? P.walk : '#fdeedd'); face(m, x0, x1, low, y, front, f ? '#dcbfa4' : '#ecd3b9', 0);
    if (way > 0) m.quad([x0, y - step, back], [x0, y - step, front], [x0, y, front], [x0, y, back], '#dcbfa6', 0); else m.quad([x1, y - step, front], [x1, y - step, back], [x1, y, back], [x1, y, front], '#dcbfa6', 0);
  }
  for (const [s, y, d] of [[1, half, 48], [-1, half * 2, 20]] as const) { const a = x + s * (n / 2) * run, b = a + s * 46; flat(m, Math.min(a, b), z - 8, Math.max(a, b), z + d, low + y, P.walk); face(m, Math.min(a, b), Math.max(a, b), low, low + y, z + d, s > 0 ? '#ecd3b9' : '#dcbfa4', 0); }
}
const bush = (m: Mesher, x: number, y: number, z: number, w: number, h: number, rng: Rng) => m.add('ico0', mix('#6cbd92', '#a3dfae', rng.next()), { x, y, z, sx: w, sy: h, sz: w * 0.6, ry: rng.next() * 3, jitter: 0.07 });

function* terrace(o: Terrace, land: Land): Generator<void> {
  const rng = new Rng(o.row * 17 + 5), m = new Mesher(false, 21 + o.row), { y, z, left, right } = o, next = TERRACES[o.row + 1], back = next ? next.z + FRONT.edge + WALL : z - HALF - 300, below = TERRACES[o.row - 1], lamps = [...streetLamps(o), ...(below ? wallLamps(o) : []), ...(next ? wallLamps(next) : [])], foot = below ? below.y - 14 : SEA + 40, parts: Part[] = [], shining: Parameters<typeof glimmer>[0][number][] = [];
  const put = (p: Piece, w: THREE.Matrix4) => { if (p.layers.solid) parts.push({ g: p.layers.solid, m: w, lamps }); if (p.layers.glow) shining.push({ g: p.layers.glow, m: w, blinks: false }); };
  // In small pieces, so that the light of the lamps has where to fade.
  const wide = Math.ceil((right - left) / 136), deep = 7; for (let i = 0; i < wide; i++) for (let j = 0; j < deep; j++) flat(m, lerp(left, right, i / wide), lerp(back, z + HALF + 18, j / deep), lerp(left, right, (i + 1) / wide), lerp(back, z + HALF + 18, (j + 1) / deep), y - 14, mix('#aedbae', '#c6e8bb', rng.next()), 0.015);
  const n = Math.round((right - left) / 68); for (let i = 0; i < n; i++) {
    const x0 = lerp(left, right, i / n), x1 = lerp(left, right, (i + 1) / n), odd = i % 2; flat(m, x0, z + HALF + 18, x1, z + HALF + 48, y - 9, odd ? P.walk : '#fbecd8'); face(m, x0, x1, y - 12, y - 9, z + HALF + 48, P.curb); flat(m, x0, z + FRONT.far - 18, x1, z + FRONT.edge, y - 9, odd ? '#fbecd8' : P.walk);
    for (let j = 0; j < 2; j++) flat(m, x0, z + HALF + 48 + j * 49, x1, z + HALF + 97 + j * 49, y - 12, P.road, 0.006); if (odd) flat(m, x0 + 8, z + FRONT.road - 3.5, x1 - 8, z + FRONT.road + 3.5, y - 11.2, P.line, 0);
  }
  yield;
  // A low wall at the edge, with a post now and then.
  const e = z + FRONT.edge; face(m, left, right, y - 14, y + 13, e + 1, '#ecd6bd'); flat(m, left, e - 8, right, e + 2, y + 13, '#fff4e4'); m.quad([right, y - 9, e - 8], [left, y - 9, e - 8], [left, y + 13, e - 8], [right, y + 13, e - 8], '#f3e2cc', 0);
  for (let x = left; x <= right + 1; x += GAP / 3) m.box(x, y - 12, e - 3, 17, 33, 17, '#f6e6d0', { jitter: 0.02 }).box(x, y + 21, e - 3, 21, 4, 21, '#fff4e4', { jitter: 0.01 });
  wall(m, o, foot, rng); yield;
  for (let x = left + 40; x < right - 20; x += 74 + rng.next() * 90) { const w = 30 + rng.next() * 34, long = rng.chance(0.4) ? 30 + rng.next() * 22 : 14 + rng.next() * 12; m.add('cone6', mix('#6cbd92', '#a3dfae', rng.next()), { x, y: y - 8 - long * 0.5, z: e + 12, rx: Math.PI, sx: w, sy: long * 1.7, sz: 18, ry: rng.next() * 3, jitter: 0.08 }).add('ico0', mix('#7cc9a4', '#a3dfae', rng.next()), { x: x + 8, y: y - 6, z: e + 10, sx: w, sy: 15, sz: 17, ry: rng.next() * 3, jitter: 0.07 }); if (below) bush(m, x + 34, foot + 12, e + WALL + 12, 30 + rng.next() * 26, 24 + rng.next() * 26, rng); }
  if (below) for (const l of wallLamps(o)) { m.box(l.x, l.y + 19, l.z - 24, 6, 5, 48, P.dark, { jitter: 0 }).add('cone4', P.dark, { x: l.x, y: l.y + 17, z: l.z, sx: 14, sy: 9, sz: 14, jitter: 0 }); const g = new Mesher(false, 2); g.add('octahedron', '#fff1b8', { x: l.x, y: l.y - 2, z: l.z, sx: 10, sy: 15, sz: 10, jitter: 0 }); shining.push({ g: g.build(), m: HERE, blinks: false }); }
  if (next) for (const i of STAIRS[o.row]!) stairs(m, o.first + (i + 0.5) * GAP, y - 14, next.z + FRONT.edge + 6, next.y - 9);
  yield; parts.push({ g: m.build(), m: HERE, lamps }); for (const x of lampsOf(o)) put(build('lamp', true, 0), at(x, y - 9, z + FRONT.far)); yield;
  // Trees between the plots, never in front of a house, and more where the street ends.
  const tree = (x: number, d: number) => put(build('tree', true, Math.floor(rng.next() * 20)), at(x + rng.range(-14, 14), y - 14, z + d + rng.range(-40, 40), 0.85 + rng.next() * 0.35));
  for (let i = 0; i <= o.count; i++) { for (const d of [-250, -60, 170]) tree(o.first + (i - 0.5) * GAP, d); yield; }
  for (const [from, to] of [[left + 40, o.first - GAP / 2 - 40], [o.last + GAP / 2 + 40, o.row ? right - 40 : right - 420]] as const) for (let x = from; x < to; x += 95) { for (let d = -330; d < 240; d += 150) if (rng.chance(0.62)) tree(x, d); yield; }
  if (!o.row) for (const [x, d, kind] of [[-250, 230, 'bench'], [-120, 230, 'bench'], [-240, 60, 'parasol'], [-250, -120, 'pond']] as const) put(build(kind, true, 0), at(LIGHTHOUSE.x + x, y - 14, z + d));
  land.solid(yield* join(parts)); yield; const shine = glimmer(shining); if (shine) land.lights(shine);
}
/** Wires along the streets: what the houses say to each other goes by, as light. */
function wires(): Shape {
  const m = new Mesher(false, 3), when: number[] = [], n = 60; for (const o of TERRACES) { const y = o.y - 7.5, z = o.z + HALF + 21; for (let i = 0; i < n; i++) { const a = (i / n) * 0.97, b = ((i + 1) / n) * 0.97; flat(m, lerp(o.left, o.right, i / n), z - 3, lerp(o.left, o.right, (i + 1) / n), z + 3, y, '#7df3ff', 0); when.push(a, a, b, a, b, b); } }
  const g = m.build(), c = array(g, 'color') as Uint8Array; when.forEach((k, i) => { c[i * 4 + 3] = 255 * k; }); return g;
}

/** How high the hill is around the terraces. It goes down to the sea at both sides, and ends right behind the last street: what one sees over it is the sky. */
export function heights() {
  const rng = new Rng(77), bumps = Array.from({ length: 9 }, () => [rng.range(0.0009, 0.003), rng.range(0.0009, 0.003), rng.next() * 6] as const), rough = (x: number, z: number) => bumps.reduce((s, [a, b, c]) => s + Math.sin(x * a + z * b + c), 0) / 4.5, soft = (k: number) => k * k * (3 - 2 * k);
  return (x: number, z: number): number => {
    const t = (FRONT.edge - z) / DEEP, inner = covered(x, z); if (inner) return inner.y - 110; const crest = 2.72 * STEP - 90, back = clamp((t - 3) / 0.9, 0, 1), climb = t < 0 ? SEA - 60 + t * 200 : Math.min(crest, (Math.floor(t) + soft(clamp((t % 1) * 2.4 - 1.4, 0, 1))) * STEP - 60) - soft(back) * 900, out = soft(clamp((Math.abs(x + 40) - 2120) / 2500, 0, 1)); return lerp(climb + rough(x, z) * (40 + 60 * clamp(t, 0, 3)), SEA - 130 + rough(x, z) * 50, out);
  };
}
/** The terrace that hides this part of the hill. In front of a wall it is still the one below, so that the hill never comes through it. */
function covered(x: number, z: number): Terrace | null { for (let i = TERRACES.length - 1; i >= 0; i--) { const o = TERRACES[i]!, low = TERRACES[i - 1]; if (z < o.z + FRONT.edge - (low && x > low.left - 60 && x < low.right + 60 ? 270 : 20)) return x > o.left - 30 && x < o.right + 30 && z > o.z - (i === TERRACES.length - 1 ? HALF + 300 : DEEP) ? o : null; } return null; }
function* hill(land: Land): Generator<void> {
  const h = heights(), m = new Mesher(false, 31), rng = new Rng(3), nx = 56, nz = 26, loose = Array.from({ length: (nx + 1) * (nz + 1) }, () => [rng.range(-50, 50), rng.range(-40, 40)] as const), p = (i: number, j: number): V => { const [a, b] = loose[j * (nx + 1) + i]!, x = -5200 + (i * 10_400) / nx + a, z = 760 - (j * 4900) / nz + b; return [x, h(x, z), z]; }, under = (v: V) => !!covered(v[0], v[2]);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) { const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1); for (const [q, r, s] of [[a, b, c], [a, c, d]] as const) { const y = (q[1] + r[1] + s[1]) / 3; if (y < SEA - 90 || (under(q) && under(r) && under(s))) continue; m.tri(q, r, s, y < SEA + 34 ? P.shore : mix(mix('#9fd6a6', '#c4e8b8', rng.next()), '#8fcfae', rng.next() * 0.4), 0.02); } }
    if (j % 6 === 5) yield;
  }
  for (const [x, z, w, y, d] of [[-2300, -4300, 1000, 1180, 500], [-1000, -4700, 1100, 1560, 500], [500, -4500, 900, 1240, 500], [1700, -4800, 1300, 1640, 500], [3100, -4400, 900, 900, 500], [-3700, -4600, 1000, 800, 500]] as const) m.add('ico1', mix('#a9cfd2', '#c5dcea', rng.next()), { x, y: 0, z, sx: w, sy: y, sz: d, ry: rng.next() * 3, jitter: 0.025 });
  yield; const k = new Kit(41); for (let i = 0, made = 0; i < 1500 && made < 190; i++) {
    const side = rng.chance(0.62), x = side ? (rng.chance(0.5) ? 1 : -1) * rng.range(2050, 3900) : rng.range(-2500, 2700), z = side ? rng.range(-2900, 330) : rng.range(-3000, -2690); if (TERRACES.some((o) => x > o.left - 90 && x < o.right + 90 && z > o.z - HALF - 330 && z < o.z + FRONT.edge + 60)) continue;
    const y = h(x, z); if (y < SEA + 60) continue; leafy(k, 1 + rng.next() * 0.9, Math.floor(rng.next() * 20), x, y - 8, z); if (++made % 40 === 0) yield;
  }
  const trees = k.build().layers.solid!; yield; land.solid(yield* join([{ g: m.build(), m: HERE }, { g: trees, m: HERE }]));
}
function* shore(land: Land): Generator<void> {
  const rng = new Rng(9), m = new Mesher(false, 51), o = TERRACES[0]!, z0 = FRONT.edge + WALL - 6, n = 46, edge = (i: number) => z0 + 128 + Math.sin(i * 0.9) * 22 + Math.sin(i * 0.37 + 2) * 30;
  for (let i = 0; i < n; i++) { const a = lerp(o.left - 900, o.right + 500, i / n), b = lerp(o.left - 900, o.right + 500, (i + 1) / n), p = edge(i), q = edge(i + 1), band = (y0: number, d0: number, y1: number, d1: number, tint: string) => m.quad([a, SEA + y0, d0 < 0 ? z0 : p + d0], [a, SEA + y1, p + d1], [b, SEA + y1, q + d1], [b, SEA + y0, d0 < 0 ? z0 : q + d0], tint, 0.015); band(62, -1, 14, 0, mix(P.shore, '#fff0cf', rng.next() * 0.5)); band(14, 0, -6, 46, '#e6c79b'); band(2, 32, 2, 84, '#d6f4f7'); band(1, 80, 1, 190, P.shallow); }
  const sea = new Mesher(false, 53); for (let i = 0; i < 40; i++) for (let j = 0; j < 22; j++) { const x = -9000 + i * 450, z = 5600 - j * 560, c = () => mix(mix(P.water, P.deep, clamp((z - 700) / 3000, 0, 1)), '#a8e2f0', rng.next() * 0.22); if (z < -600 && Math.abs(x + 225) < 1900) continue; sea.tri([x, SEA, z], [x + 450, SEA, z], [x + 450, SEA, z - 560], c(), 0.012).tri([x, SEA, z], [x + 450, SEA, z - 560], [x, SEA, z - 560], c(), 0.012); }
  // And a long way further, a little under it: on a tall or a low screen the end of the water was in sight.
  { const c = mix(P.deep, '#a8e2f0', 0.11), [l, r, n, f, y] = [-26000, 26000, 18000, -700, SEA - 26]; sea.tri([l, y, n], [r, y, n], [r, y, f], c, 0).tri([l, y, n], [r, y, f], [l, y, f], c, 0); }
  // Foam, as short lines.
  for (let i = 0; i < 120; i++) { const x = rng.range(-4200, 4200), z = z0 + 330 + rng.next() ** 1.6 * 2600; flat(sea, x, z, x + 50 + rng.next() * 70, z + 7, SEA + 1.5, '#e2f7fc', 0); }
  land.sea(yield* join([{ g: sea.build(), m: HERE }])); yield;
  // A quiet beach: some parasols, towels and rocks.
  for (const [i, [x, t]] of ([[-1750, '#ef8b70'], [-1240, '#ffcf4a'], [-560, '#7fb0e8'], [240, '#ef8b70'], [820, '#b49be2']] as const).entries()) { const z = z0 + 62, y = SEA + 40; m.add('cylinder', '#fff8ec', { x, y: y + 40, z, sx: 3, sy: 90, sz: 3 }).box(x + 66, y - 6, z + 8, 34, 5, 66, i % 2 ? '#f3a9b8' : '#a8c9ef', { jitter: 0.02 }); for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU, b = ((q + 1) / 8) * TAU, r = 50; m.tri([x, y + 98, z], [x + Math.cos(b) * r, y + 72, z + Math.sin(b) * r], [x + Math.cos(a) * r, y + 72, z + Math.sin(a) * r], q % 2 ? t : '#fff4e2', 0.02); } }
  for (let i = 0; i < 26; i++) m.add('ico0', mix(P.rock, '#ffffff', rng.next() * 0.3), { x: rng.range(o.left - 700, o.right + 400), y: SEA + 8, z: z0 + 150 + rng.next() * 70, sx: 16 + rng.next() * 22, sy: 14 + rng.next() * 12, sz: 16 + rng.next() * 16, ry: i, jitter: 0.08 });
  yield; lighthouse(m); land.solid(yield* join([{ g: m.build(), m: HERE, lamps: [...lampsOf(o).map((x): Lamp => ({ x, y: 40, z: FRONT.far + 60, far: 330, power: 0.6 })), { x: LIGHTHOUSE.x, y: 60, z: LIGHTHOUSE.z + 90, far: 330, power: 0.9 }] }])); yield;
  // What the lights of the shore and the moon leave on the water.
  const g = new Mesher(false, 61), streak = (x: number, tint: string, long: number, thick: number) => { for (let i = 0; i < long; i++) { const k = i / long, z = z0 + 200 + k * long * 46, w = thick * (1 + k * 1.6) * (0.5 + rng.next()), a = x + rng.range(-16, 16) * (1 + k); flat(g, a - w / 2, z, a + w / 2, z + 9 + k * 8, SEA + 3, mix(tint, '#000000', k * 0.72), 0); } };
  for (const x of lampsOf(o)) streak(x, '#e0a458', 22, 40); for (let i = 0; i < o.count; i++) { streak(o.first + i * GAP - 60, '#3f8fae', 15, 34); streak(o.first + i * GAP + 70, '#c98a4a', 13, 30); } streak(LIGHTHOUSE.x, '#ffd98a', 40, 54);
  for (let i = 0; i < 90; i++) { const k = rng.next(), x = 3300 + rng.range(-130, 130) * (1 + k * 2), z = z0 + 260 + k * 3400; flat(g, x, z, x + 60 + rng.next() * 120, z + 12, SEA + 3, mix('#b9c0f5', '#000000', rng.next() * 0.6), 0); }
  land.glints(glimmer([{ g: g.build(), m: HERE, blinks: true }])!); land.lights(lampRoom()); land.beam(beam()); land.wire(wires());
}
const TOWER = 330;
/** Where the light of the lighthouse turns. */
export const LANTERN = { x: LIGHTHOUSE.x, y: TOWER + 6, z: LIGHTHOUSE.z } as const;
function lighthouse(m: Mesher) {
  const { x, z } = LIGHTHOUSE, n = 10, stage = 6, R = (y: number) => lerp(54, 33, clamp(y / TOWER, 0, 1)), ring = (y: number): V[] => Array.from({ length: n }, (_, i): V => [x + Math.cos((i / n) * TAU) * R(y), y + 8, z + Math.sin((i / n) * TAU) * R(y)]); m.add('cylinder', '#eadbc8', { x, y: -6, z, sx: 88, sy: 18, sz: 88 }).add('cylinder', '#fff4e4', { x, y: 6, z, sx: 76, sy: 10, sz: 76 });
  for (let j = 0; j < stage; j++) { const a = ring((j / stage) * (TOWER - 26)), b = ring(((j + 1) / stage) * (TOWER - 26)); for (let i = 0; i < n; i++) { const q = (i + 1) % n; m.quad(a[q]!, a[i]!, b[i]!, b[q]!, j % 2 ? '#ef7f68' : '#fffaf2', 0.02); } }
  m.box(x, 8, z + 50, 26, 46, 12, P.door).add('cylinder', '#fff4e4', { x, y: TOWER - 14, z, sx: 50, sy: 8, sz: 50 }).add('cylinder', '#5a5480', { x, y: TOWER + 30, z, sx: 34, sy: 6, sz: 34 }).add('cone6', '#ef7f68', { x, y: TOWER + 50, z, sx: 38, sy: 36, sz: 38 }).add('ico0', '#ffcf4a', { x, y: TOWER + 71, z, s: 6 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.box(x + Math.cos(a) * 27, TOWER - 10, z + Math.sin(a) * 27, 4, 40, 4, '#5a5480'); }
}
/** Its lamp and three windows. */
const lampRoom = () => { const m = new Mesher(false, 3), { x, y, z } = LANTERN; m.add('cylinder', '#fff1b8', { x, y, z, sx: 22, sy: 34, sz: 22, jitter: 0.02 }); for (const [v, r] of [[70, 47.5], [170, 41], [250, 37]] as const) m.quad([x - 7, v, z + r + 1.5], [x + 7, v, z + r + 1.5], [x + 7, v + 20, z + r], [x - 7, v + 20, z + r], '#ffd98a', 0); return glimmer([{ g: m.build(), m: HERE, blinks: false }])!; };
/** Two rays, brighter at the lamp. Around the origin, because they turn. */
function beam(): Shape {
  const m = new Mesher(false, 3), n = 6, long = 1500, shade: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (t: number, x: number, r: number): V => [s * x, Math.sin(t) * r, Math.cos(t) * r]; m.quad(p(a, 14, 9), p(b, 14, 9), p(b, long, 130), p(a, long, 130), '#ffffff', 0); shade.push(1, 1, 0, 1, 0, 0); }
  const g = m.build(), c = array(g, 'color') as Uint8Array; shade.forEach((k, i) => { c[i * 4] = 255 * k; c[i * 4 + 1] = 226 * k; c[i * 4 + 2] = 160 * k; }); return g;
}
function* afloat(land: Land): Generator<void> {
  const rng = new Rng(15), c = new Mesher(false, 71); for (const [x, y, z, s] of [[-3600, 2050, -5200, 1.5], [-1500, 2500, -5600, 1.1], [900, 2250, -5300, 1.7], [3300, 2600, -5700, 1.3], [5300, 2100, -5400, 1.6], [-5600, 2500, -5700, 1.3]] as const) for (let i = 0; i < 5; i++) c.add('ico1', mix('#ffffff', '#e9eefc', rng.next()), { x: x + (i - 2) * 150 * s, y: y + (i % 2) * 34 * s, z: z + rng.range(-40, 40), sx: (150 - Math.abs(i - 2) * 34) * s, sy: (78 - Math.abs(i - 2) * 16) * s, sz: 90 * s, jitter: 0.02 }); land.clouds(yield* join([{ g: c.build(), m: HERE }])); yield;
  const b = new Mesher(false, 81); b.quad([-46, 0, 0], [38, 0, 0], [62, 26, 17], [-46, 26, 17], '#ef8b70', 0.02).quad([38, 0, 0], [-46, 0, 0], [-46, 26, -17], [62, 26, -17], '#d9745c', 0.02).tri([-46, 26, -17], [-46, 26, 17], [62, 26, 0], P.crate, 0.02).box(4, 24, 0, 4, 128, 4, P.trunk);
  for (const s of [1, -1]) for (const [p, q, r, tint] of [[[-40, 40, s], [2, 40, s], [2, 148, s], '#fffaf2'], [[8, 36, s], [58, 36, s], [8, 128, s], '#ffd98a']] as const) b.tri(p, s > 0 ? q : r, s > 0 ? r : q, tint, 0.02); land.boats(yield* join([{ g: b.build(), m: HERE, lamps: [{ x: -10, y: 60, z: 40, far: 200, power: 0.8 }] }]));
}
/** All of it, the terrace of whoever looks first. */
export function* landscape(land: Land, first: number): Generator<void> { yield* terrace(TERRACES[first]!, land); yield* shore(land); for (const o of TERRACES) if (o.row !== first) yield* terrace(o, land); yield* hill(land); yield* afloat(land); }

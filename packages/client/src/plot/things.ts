/** The shape of everything that one can put on a plot. Each one stands on the ground with its middle at the origin and looks towards the street. A metre is 40. */
import * as THREE from 'three';
import type { Look, ThingId } from '@bitlets/shared';
import { mix } from '../render/geometry.ts';
import { bugModel, gemModel } from '../render/models.ts';
import { PALETTE as P } from '../render/palette.ts';
import { GARDEN, GARDEN_MOVING, GARDEN_SHAPES, gardenPose, isPortrait, type GardenMoving } from './garden.ts';
import { GUARDS, GUARDS_MOVING, GUARD_SHAPES, type GuardMoving } from './guards.ts';
import { Kit, LEDS, type Piece } from './kit.ts';

const TAU = Math.PI * 2, DARK = '#4d4778', CASE = '#5d5590', LID = '#8f86c4', SLOT = '#352e60', GOLD = '#ffcf4a', AMBER = '#e2a92e', CREAM = P.trim, PIPE = '#6b6596', STEEL = '#e6dff5', SHADE = '#3a3463';

/** A bolt, as triangles that look towards the street. */
const BOLT = [[[3, 9.5], [-7, -1.5], [-0.5, -1.5]], [[3, 9.5], [-0.5, -1.5], [1.5, 1.8]], [[1.5, 1.8], [-1.5, -1.5], [-2.5, -9.5]], [[1.5, 1.8], [-2.5, -9.5], [7, 1.8]]] as const;
/** Without energy: a dark plate with a bolt crossed out. The shape says it, not only the colour. */
function sleeping(k: Kit, y: number, z: number, s = 1) {
  const p = ([x, v]: readonly [number, number], o: number) => [x * s, y + v * s, z + o] as const; k.m.add('cylinder', '#fff4e2', { y, z, rx: Math.PI / 2, sx: 15 * s, sy: 3, sz: 15 * s, jitter: 0 }).add('cylinder', P.ink, { y, z: z + 1, rx: Math.PI / 2, sx: 12.6 * s, sy: 3.4, sz: 12.6 * s, jitter: 0 });
  for (const [a, b, c] of BOLT) k.g.tri(p(a, 3.2), p(b, 3.2), p(c, 3.2), '#ffcf4a', 0);
  for (const [w, o, c] of [[5.4, 3.5, P.ink], [2.9, 3.9, '#ff6a5a']] as const) { const d = 9.2, h = w / 2; k.g.quad(p([-d - h * 0.7, d - h * 0.7], o), p([d - h * 0.7, -d - h * 0.7], o), p([d + h * 0.7, -d + h * 0.7], o), p([-d + h * 0.7, d + h * 0.7], o), c, 0); }
}
/** Rows of lights in the front of something, or only the holes when it is off. */
function rows(k: Kit, x: number, y: number, z: number, w: number, n: number, each: number, on: boolean) {
  for (let i = 0; i < n; i++) {
    const by = y + i * each; k.m.box(x, by, z, w, each - 3.4, 2.4, i % 3 ? SLOT : '#453d78'); if (!on) { k.led(x + w / 2 - 7, by + each / 2 - 3, z + 1.4, 7, 2.2, LAMP, false); continue; }
    const lights = Math.floor((w - 16) / 6.2); for (let q = 0; q < lights; q++) if (k.rng.next() < 0.86) k.led(x - w / 2 + 6 + q * 6.2, by + each / 2 - 3.6, z + 1.4, 3.7, 3.7, k.rng.pick(LEDS)); k.led(x + w / 2 - 7, by + each / 2 - 3, z + 1.4, 8, 2.8, i % 2 ? '#7df3ff' : '#7ef0b0', false);
  }
}
const LAMP = '#5a5288';

const SERVERS: Partial<Record<ThingId, (k: Kit, on: boolean) => void>> = {
  old(k, on) {
    k.m.box(0, 18, 0, 37, 4, 34, '#e6b283'); for (const x of [-15, 15]) k.m.box(x, 0, 0, 4, 18, 30, '#c98c66');
    k.m.box(0, 22, -2, 32, 5, 25, on ? '#c4b594' : '#8f86a0').box(0, 27, -2, 30, 25, 24, on ? '#dccfae' : '#a49cb0').box(0, 30, -16, 21, 17, 9, on ? '#c4b594' : '#8f86a0').box(0, 22, 14.5, 25, 2.4, 7, on ? '#f1e7cd' : '#b4adc0');
    k.led(0, 31.5, 10.3, 24, 17, on ? '#17233f' : '#241f3d', false); if (!on) return;
    for (const [x, y, w] of [[-5.5, 42, 4], [5.5, 42, 4], [-7, 36.4, 3], [-3.5, 35, 3.8], [0, 35, 3.8], [3.5, 35, 3.8], [7, 36.4, 3]] as const) k.led(x, y, 10.6, w, 2.7, '#7dffb8', false); k.led(9.5, 28, 10.6, 2.6, 2, '#ffcf5a');
  },
  rack(k, on) { k.m.box(0, 0, 0, 37, 4, 34, SHADE).box(0, 4, 0, 34, 60, 30, on ? CASE : '#4a4470').box(0, 64, 0, 37, 4, 34, on ? LID : '#6b6596'); rows(k, 0, 8, 15.4, 30, 4, 13.8, on); },
  blade(k, on) {
    // Thin cards standing next to each other, in a pale frame with a stripe of light.
    k.m.box(0, 0, 0, 38, 5, 35, SHADE).box(0, 5, 0, 36, 66, 31, on ? '#c9c2ea' : '#7d7699').box(0, 9, 14.6, 31, 52, 3, SLOT).box(0, 71, 0, 38, 5, 35, on ? '#7a6aa8' : '#5a5480');
    for (let i = 0; i < 6; i++) { const x = -12.5 + i * 5; k.m.box(x, 11, 15.4, 3.6, 48, 3.4, on ? (i % 2 ? '#7f74b8' : '#8f86c4') : '#524b7a'); if (!on) continue; k.led(x, 53, 17.4, 2.5, 4, '#7df3ff', false); for (let q = 0; q < 6; q++) if (k.rng.next() < 0.8) k.led(x, 15 + q * 6, 17.4, 2.3, 3.2, k.rng.pick(LEDS)); }
    k.led(0, 64, 15.8, 30, 3, on ? '#7df3ff' : LAMP, false);
  },
  quantum(k, on) {
    // The golden lamp that keeps it cold, hanging in a glass.
    const g = on ? GOLD : '#8d8468', a = on ? AMBER : '#756d58'; k.m.add('cylinder', SHADE, { y: 4, sx: 19, sy: 8, sz: 18 }).add('cylinder', on ? '#7a6aa8' : '#5a5480', { y: 10, sx: 16, sy: 4, sz: 16 }).add('cylinder', on ? '#7a6aa8' : '#5a5480', { y: 75, sx: 18, sy: 7, sz: 18 }).add('cylinder', on ? '#b49be2' : '#6b6596', { y: 80, sx: 13, sy: 4, sz: 13 });
    for (const [y, r] of [[68, 13.5], [57, 11.5], [46.5, 9.4], [37, 7.4]] as const) k.m.add('cylinder', g, { y, sx: r, sy: 2.6, sz: r }).add('cylinder', a, { y: y - 2, sx: r * 0.8, sy: 1.6, sz: r * 0.8 });
    for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; k.m.box(Math.cos(q) * 6.4, 37, Math.sin(q) * 6.4, 1.3, 32, 1.3, i % 2 ? g : CREAM); } k.m.box(0, 28, 0, 5, 10, 5, a);
    if (on) { k.g.add('ico1', '#7df3ff', { y: 23.5, s: 7.4, jitter: 0.05 }); for (let i = 0; i < 5; i++) k.led(-8 + i * 4, 8.6, 16.6, 2.2, 2.8, k.rng.pick(LEDS)); } else k.m.add('ico1', SHADE, { y: 23.5, s: 6.6 });
    const h = 60, r = 16.6; for (let i = 0; i < 10; i++) { const p = (i / 10) * TAU, q = ((i + 1) / 10) * TAU; k.c.quad([Math.cos(q) * r, 12, Math.sin(q) * r], [Math.cos(p) * r, 12, Math.sin(p) * r], [Math.cos(p) * r, 12 + h, Math.sin(p) * r], [Math.cos(q) * r, 12 + h, Math.sin(q) * r], '#dff4ff', 0.02); }
  },
  mega(k, on) {
    // As big as a building: towers of light around a core.
    k.m.box(0, 0, 0, 196, 10, 188, LID).box(0, 10, 0, 180, 7, 172, DARK);
    for (const [x, z, h] of [[-62, -48, 214], [0, -54, 268], [62, -48, 214], [-62, 34, 142], [62, 34, 142]] as const) { k.m.box(x, 17, z, 52, h, 50, on ? CASE : '#4a4470').box(x, 17 + h, z, 59, 7, 57, on ? '#b49be2' : '#6b6596'); rows(k, x, 25, z + 25.4, 44, Math.floor((h - 14) / 16), 16, on); }
    k.m.add('cylinder', DARK, { y: 29, z: 48, sx: 34, sy: 24, sz: 34 }).add('cylinder', on ? GOLD : '#8d8468', { y: 43, z: 48, sx: 37, sy: 5, sz: 37 });
    for (const [s, c] of [[-1, '#5fc8f0'], [1, '#ff7a6a']] as const) for (let i = 0; i < 2; i++) k.m.add('torus', on ? c : '#6b6596', { x: s * 30, y: 128 + i * 38, z: -14, s: 28 });
    k.m.box(-60, 238, -48, 34, 13, 30, STEEL).add('cylinder', PIPE, { x: -60, y: 253, z: -48, sx: 13, sy: 4, sz: 13 });
    if (on) { k.g.add('ico1', '#7df3ff', { y: 74, z: 48, s: 22, jitter: 0.05 }); k.c.add('ico1', '#dff4ff', { y: 74, z: 48, s: 31, jitter: 0.02 }); k.pool(0, 70, 150, '#3fa8c8', 17.6).pool(0, 120, 150, '#2f86a8'); } else { k.m.add('ico1', SHADE, { y: 70, z: 48, s: 20 }); sleeping(k, 78, 72, 1.8); }
  },
};

/** A tree as those of the island. `kind` changes its colour. */
function tree(k: Kit, s: number, kind: number) {
  const c = [P.leaves[0], P.leaves[3], P.leaves[2], P.leaves[4], P.leaves[1]][kind % 5]!, turn = kind * 1.3; k.m.add('cylinder', P.trunk, { y: 20 * s, sx: 6.5 * s, sy: 42 * s, sz: 6.5 * s }).add('ico1', c, { y: 60 * s, sx: 32 * s, sy: 29 * s, sz: 32 * s, ry: turn, jitter: 0.07 });
  for (const [x, y, z, size, tint, q] of [[17, 71, 9, 20, mix(c, '#ffffff', 0.1), 1], [-19, 54, 8, 19, mix(c, P.dark, 0.08), 2], [-4, 86, -4, 17, mix(c, '#ffffff', 0.16), 3]] as const) k.m.add('ico0', tint, { x: x * s, y: y * s, z: z * s, s: size * s, ry: turn * q, jitter: 0.07 });
}
const plinth = (k: Kit, w: number) => k.m.box(0, 0, 0, w, 5, w, '#d9cdee').box(0, 5, 0, w - 12, 17, w - 12, CREAM).box(0, 22, 0, w - 5, 5, w - 5, GOLD);
/** All gold, and as dark or as light as it was. */
function gilded(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.clone(), a = (c.attributes.color as THREE.BufferAttribute).array as Uint8Array, dark = new THREE.Color('#b9762a'), mid = new THREE.Color('#ffc23d'), light = new THREE.Color('#ffeaa0'), o = new THREE.Color();
  for (let i = 0; i < a.length; i += 4) { const l = (a[i]! * 0.3 + a[i + 1]! * 0.59 + a[i + 2]! * 0.11) / 255; if (l < 0.5) o.copy(dark).lerp(mid, l * 2); else o.copy(mid).lerp(light, (l - 0.5) * 1.5); a[i] = o.r * 255; a[i + 1] = o.g * 255; a[i + 2] = o.b * 255; }
  return c;
}

const OUTSIDE: Partial<Record<ThingId, (k: Kit, kind: number, who?: Look) => void>> = {
  ...GARDEN,
  solar(k) {
    const tilt = 0.52, at = (x: number, z: number, up: number) => ({ x, y: 27 - z * Math.sin(tilt) + up * Math.cos(tilt), z: z * Math.cos(tilt) + up * Math.sin(tilt), rx: tilt });
    k.m.box(0, 0, 0, 58, 4, 34, '#d9cdee').box(-18, 4, -8, 5, 26, 5, PIPE).box(18, 4, -8, 5, 26, 5, PIPE).box(-18, 4, 10, 5, 14, 5, PIPE).box(18, 4, 10, 5, 14, 5, PIPE);
    k.m.add('box', CREAM, { ...at(0, 0, 0), sx: 74, sy: 4, sz: 60 }).add('box', DARK, { ...at(0, 0, 1.4), sx: 69, sy: 3, sz: 55 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.m.add('box', (i + j) % 2 ? '#4f8fd6' : '#3f78c4', { ...at(-25.5 + i * 17, -18 + j * 18, 3), sx: 15.4, sy: 1.6, sz: 16.4, jitter: 0.09 });
    k.m.box(0, 4, 21, 14, 9, 8, STEEL); k.led(-2.5, 7, 25.2, 3, 3, '#7ef0b0'); k.led(2.5, 7, 25.2, 3, 3, GOLD, false);
  },
  windmill(k) {
    k.m.box(0, 0, 0, 56, 5, 56, '#d9cdee').box(0, 5, 0, 34, 16, 34, CREAM).add(new THREE.CylinderGeometry(4.6, 10, 112, 7), '#fbf7ff', { y: 74 }).box(0, 126, -3, 13, 13, 30, STEEL).box(0, 128, -16, 9, 9, 6, '#ef8b70').box(0, 9, 17.4, 11, 12, 2, P.door); k.led(11, 10, 17.4, 4, 4, '#7ef0b0');
  },
  generator(k) {
    k.m.box(0, 0, 0, 114, 7, 70, DARK).box(-9, 7, 0, 84, 46, 54, '#f2a05b').box(-9, 53, 0, 90, 6, 60, '#ffbf80').box(-9, 7, 0, 86, 7, 56, '#c9743f').box(43, 7, 4, 20, 34, 42, STEEL).box(43, 41, 4, 24, 5, 46, LID);
    for (let i = 0; i < 6; i++) k.m.box(-41 + i * 7, 20, 27.4, 4, 26, 2, '#8c4a36'); for (const x of [-28, -8]) k.m.add('cylinder', PIPE, { x, y: 74, z: -12, sx: 6, sy: 34, sz: 6 }).add('cylinder', DARK, { x, y: 92, z: -12, sx: 7.4, sy: 5, sz: 7.4 });
    k.m.box(17, 20, 27.6, 25, 26, 2, P.ink); for (const [a, b, c] of BOLT) k.g.tri([17 + a[0], 33 + a[1], 29.4], [17 + b[0], 33 + b[1], 29.4], [17 + c[0], 33 + c[1], 29.4], GOLD, 0);
    for (let i = 0; i < 4; i++) k.led(43, 13 + i * 6.4, 25.4, 13, 3.6, i < 3 ? '#7ef0b0' : GOLD, i === 3);
  },
  reactor(k) {
    // The tower where the water cools down, and the core next to it.
    const wall = [[37, 0], [31, 26], [26.5, 56], [27, 84], [31, 104]] as const, tower = new THREE.LatheGeometry(wall.map(([r, y]) => new THREE.Vector2(r, y)), 11); k.m.box(0, 0, 0, 154, 7, 154, '#d9cdee').box(0, 7, 0, 146, 2, 146, '#b9b4d4');
    for (const [x, z, s] of [[-34, -34, 1], [36, -40, 0.86]] as const) { k.m.add(tower, '#fbf3ea', { x, y: 9, z, s, jitter: 0.03 }).add('torus', '#ef8b70', { x, y: 9 + 97 * s, z, rx: Math.PI / 2, s: 30 * s }).add('cylinder', '#7d7aa6', { x, y: 9 + 99 * s, z, sx: 28 * s, sy: 2, sz: 28 * s }); for (const [dx, dy, dz, r] of [[0, 16, 0, 21], [12, 30, 4, 17], [-9, 38, -3, 15], [4, 52, 0, 11]] as const) k.m.add('ico1', '#ffffff', { x: x + dx * s, y: 9 + (97 + dy) * s, z: z + dz, s: r * s, jitter: 0.02 }); }
    k.m.add('cylinder', DARK, { x: 22, y: 20, z: 34, sx: 34, sy: 24, sz: 34 }).add('cylinder', GOLD, { x: 22, y: 33, z: 34, sx: 37, sy: 5, sz: 37 }); k.g.add('ico1', '#7ef0b0', { x: 22, y: 50, z: 34, sx: 22, sy: 24, sz: 22, jitter: 0.06 }); k.c.add('ico1', '#dff4ff', { x: 22, y: 48, z: 34, s: 32, jitter: 0.02 }); k.pool(22, 50, 130, '#3fae78', 9.6);
    for (const [z, c] of [[24, '#ff7a6a'], [44, '#5fc8f0']] as const) k.m.add('cylinder', c, { x: -28, y: 18, z, rz: Math.PI / 2, sx: 5, sy: 50, sz: 5 }); k.m.box(-56, 9, 36, 28, 38, 44, STEEL).box(-56, 47, 36, 32, 5, 48, '#ef8b70'); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.led(-63 + i * 7, 20 + j * 7, 58.4, 4.4, 4.4, k.rng.pick(LEDS));
  },
  path(k, kind) { const s = [[-9.5, -9.5, 17, 17], [9.5, -10, 18, 16], [-10, 9.5, 16, 18], [9, 10, 19, 17]] as const; s.forEach(([x, z, w, d], i) => k.m.box(x, 0, z, w, 2 + ((i + kind) % 3) * 0.5, d, (i + kind) % 2 ? P.walk : P.plaza2, { jitter: 0.03 })); },
  flowers(k) { k.m.box(0, 0, 0, 72, 9, 30, P.crate2).box(0, 3, 0, 75, 3, 33, P.crate).box(0, 8, 0, 66, 2, 24, '#8a6458'); for (let i = 0; i < 13; i++) { const x = -29 + (i % 7) * 9.7 + (i > 6 ? 4.8 : 0), z = i > 6 ? 5.5 : -5; k.m.add('cone4', '#5fb37f', { x, y: 14, z, sx: 3.4, sy: 10, sz: 3.4, ry: i }).add('ico0', ['#ff9d8a', '#fff1b8', '#c7a8f2', '#ff8fb0'][i % 4]!, { x, y: 20 + (i % 3) * 2.4, z, s: 5.2, ry: i, jitter: 0.08 }); } },
  hedge(k) { k.m.box(0, 0, 0, 38, 30, 38, '#5fb37f', { jitter: 0.06 }).box(0, 28, 0, 34, 7, 34, '#7cc98f', { jitter: 0.06 }); for (const [x, y, z] of [[-12, 34, 8], [9, 35, -7], [15, 20, 18], [-16, 12, 17]] as const) k.m.add('ico0', '#93d6a0', { x, y, z, s: 6, ry: x, jitter: 0.08 }); },
  sapling(k, kind) { tree(k, 0.62, kind); k.m.add('cylinder', '#c98c66', { y: 2, sx: 13, sy: 4, sz: 13 }); },
  lamp(k) { k.m.add('cylinder', '#d9cdee', { y: 2, sx: 11, sy: 4, sz: 11 }).add('cylinder', P.dark, { y: 34, sx: 2.8, sy: 62, sz: 2.8 }).add('cylinder', P.dark, { y: 65, sx: 7, sy: 3, sz: 7 }).add('cone6', P.dark, { y: 86, sx: 10, sy: 7, sz: 10 }); k.g.add('ico1', '#fff1b8', { y: 74.5, s: 9.4, jitter: 0.02 }); k.pool(0, 0, 92, '#d99a4a'); },
  bench(k) { k.m.box(0, 15, 6, 70, 4, 7, P.crate).box(0, 15, -2.5, 70, 4, 7, '#eec19a').box(0, 24, -9, 70, 6, 3.4, P.crate, { rx: -0.14 }).box(0, 32.5, -10.4, 70, 6, 3.4, '#eec19a', { rx: -0.14 }); for (const x of [-29, 29]) k.m.box(x, 0, 7, 4, 15, 4, P.metal).box(x, 0, -7, 4, 15, 4, P.metal).box(x, 19, -10.6, 4, 20, 3, P.metal, { rx: -0.14 }).box(x, 25, 1, 4.4, 3, 21, P.dark).box(x, 19, 8.5, 3, 7, 3, P.metal); },
  workbench(k) {
    // A table with a vice and a lamp, and behind it a board with tools and a weapon that waits for a part.
    for (const x of [-32, 32]) k.m.box(x, 0, -8, 6, 24, 6, P.metal).box(x, 0, 10, 6, 24, 6, P.metal); k.m.box(0, 24, 1, 76, 6, 34, P.crate).box(0, 8, 1, 62, 3, 26, '#eec19a').box(-16, 11, 2, 22, 10, 18, '#ef8b70').box(-16, 15, 11.4, 8, 3, 1.4, CREAM);
    k.m.box(0, 30, -13, 74, 30, 3, DARK).box(0, 60, -13, 78, 4, 6, LID); for (const [x, y, h, c] of [[-30, 42, 14, '#ff7a6a'], [-23, 44, 11, GOLD], [-16, 40, 16, '#5fc8f0']] as const) k.m.box(x, y, -10.6, 2.6, h, 2, c).box(x, y - 2, -10.4, 5, 4, 2.4, STEEL);
    k.m.box(9, 46, -10.4, 30, 5, 3, STEEL).box(20, 41, -10.4, 5, 7, 3, PIPE).box(-4, 47, -10.4, 6, 3, 2.4, '#7df3ff').box(23, 30, 4, 12, 9, 12, PIPE).box(23, 39, 1.4, 13, 5, 4, STEEL).box(23, 39, 8, 13, 5, 4, STEEL).box(-20, 30, 6, 15, 2.4, 9, CREAM);
    k.m.box(-33, 30, -4, 3, 22, 3, P.dark).box(-27, 51, -2, 15, 3, 5, P.dark); k.g.add('ico1', '#fff1b8', { x: -20, y: 48, z: -1, s: 4.4, jitter: 0.02 }); k.led(33, 33, 12, 4, 4, '#7ef0b0'); k.pool(0, 8, 84, '#d99a4a');
  },
  parasol(k) {
    k.m.box(0, 0, 0, 70, 2.4, 70, CREAM).box(0, 2, 0, 4.6, 66, 4.6, P.trunk).add('cylinder', P.crate, { y: 24, sx: 19, sy: 4, sz: 19 }); for (const [x, z] of [[-24, 9], [24, -6], [4, 25]] as const) k.m.add('cylinder', '#ef8b70', { x, y: 9, z, sx: 8.6, sy: 13, sz: 8.6 }).add('cylinder', CREAM, { x, y: 16, z, sx: 9.4, sy: 3, sz: 9.4 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU, r = 41; k.m.tri([0, 84, 0], [Math.cos(b) * r, 63, Math.sin(b) * r], [Math.cos(a) * r, 63, Math.sin(a) * r], i % 2 ? CREAM : '#f3a9b8', 0.02).tri([0, 80, 0], [Math.cos(a) * r, 62.6, Math.sin(a) * r], [Math.cos(b) * r, 62.6, Math.sin(b) * r], '#c97f92', 0.02); } k.m.add('ico0', GOLD, { y: 86, s: 5 });
    k.m.add('cylinder', '#7df0ff', { x: -6, y: 30, z: 5, sx: 3.4, sy: 8, sz: 3.4 }).box(-5, 33, 5, 1, 9, 1, '#ff6a5a', { rz: -0.3 });
  },
  pond(k) {
    const n = 14, ring = (r: number, y: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, q = r * (1 + 0.06 * Math.sin(i * 2.3) + 0.04 * Math.cos(i * 4.1)); return [Math.cos(a) * 72 * q, y, Math.sin(a) * 52 * q] as const; }), bank = ring(1, 0.6), edge = ring(0.94, 5), shore = ring(0.83, 4), deep = ring(0.45, 3.4);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.m.quad(bank[j]!, bank[i]!, edge[i]!, edge[j]!, P.curb).quad(edge[j]!, edge[i]!, shore[i]!, shore[j]!, P.shore).quad(shore[j]!, shore[i]!, deep[i]!, deep[j]!, P.shallow, 0.05).tri([0, 3.4, 0], deep[j]!, deep[i]!, P.water, 0.06); if (i % 3 === 0) k.m.add('ico0', P.rock, { x: edge[i]![0], y: 6, z: edge[i]![2], sx: 9, sy: 7, sz: 8, ry: i, jitter: 0.08 }); }
    for (const [x, z, r] of [[-30, 14, 10], [-16, 22, 7], [28, -12, 9]] as const) k.m.add('cylinder', P.leaves[0], { x, y: 5, z, sx: r, sy: 1.6, sz: r, ry: x }); k.m.add('ico0', '#ff9d8a', { x: -30, y: 8, z: 14, s: 4.6 });
    // A rubber duck. Somebody has to test all this.
    k.m.add('ico1', '#ffd34d', { x: 14, y: 11, z: 10, sx: 11, sy: 8.4, sz: 9 }).add('ico1', '#ffd34d', { x: 20, y: 21, z: 12, s: 6.4 }).add('cone4', '#ff9035', { x: 26, y: 20, z: 14.5, rz: -Math.PI / 2, ry: -0.4, sx: 2.6, sy: 6, sz: 3.6 }).box(23.4, 22, 16.4, 1.8, 2.4, 1.4, P.ink).box(18.6, 22, 18, 1.8, 2.4, 1.4, P.ink);
  },
  gem(k) { plinth(k, 66); k.pool(0, 6, 104, '#7a55d8'); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; k.m.add('octahedron', '#c9a4ff', { x: Math.cos(a) * 25, y: 33, z: Math.sin(a) * 25, sx: 4, sy: 9, sz: 4 }); } },
  goose(k) { plinth(k, 72); const g = gilded(bugModel('goose', 0)); k.treasure(g, 0, 26, -3, 23, [0, 0.42, 0]); k.led(0, 9, 30.4, 26, 8, '#8d6fd1', false); k.pool(0, 6, 100, '#c98a2a'); },
  tree(k, kind) { tree(k, [1.02, 0.86, 1.1, 0.94][kind % 4]!, kind); },
  rock(k, kind) { const s = 0.86 + (kind % 3) * 0.16; k.m.add('ico0', P.rock, { y: 10 * s, sx: 18 * s, sy: 14 * s, sz: 16 * s, ry: kind, rx: kind * 0.7, jitter: 0.09 }).add('ico0', mix(P.rock, '#ffffff', 0.22), { x: 12 * s, y: 5 * s, z: 8 * s, s: 8 * s, ry: kind * 2, jitter: 0.09 }).add('ico0', mix(P.rock, P.dark, 0.12), { x: -11 * s, y: 4 * s, z: 7 * s, s: 6.4 * s, ry: kind * 3, jitter: 0.09 }); },
};

/** How many different ones there are of each, so that a wood is not the same tree again and again. */
const KINDS: Partial<Record<ThingId, number>> = { tree: 20, rock: 6, sapling: 5, path: 6, sunflowers: 2 };
export const looks = (kind: ThingId, id: number) => id % (KINDS[kind] ?? 1);
/** What tells apart two pieces that do not look the same. */
export const nameOf = (kind: ThingId, on: boolean, look: number, who?: Look) => `${kind} ${on} ${look}${who && isPortrait(kind) ? ` ${who.shape} ${who.finish ?? ''} ${who.eyes} ${who.hat} ${who.color}` : ''}`;
/** `who` is the owner of the plot, for what looks like them. */
export function build(kind: ThingId, on: boolean, look: number, who?: Look): Piece {
  const k = new Kit(look + 1), server = SERVERS[kind]; if (server) { server(k, on); if (!on && kind !== 'mega') sleeping(k, 40, kind === 'old' ? 13 : 20); } else if (GUARDS[kind]) GUARDS[kind](k, on); else OUTSIDE[kind]?.(k, look, who); return k.build();
}

/** What moves by itself, in the colours that it has, and where it goes on top of what stays still. */
export type Moving = 'rotor' | 'gem' | GardenMoving | GuardMoving;
export const MOVING: Partial<Record<ThingId, { what: Moving; y: number; z: number }>> = { windmill: { what: 'rotor', y: 132, z: 15 }, gem: { what: 'gem', y: 64, z: 0 }, ...GARDEN_MOVING, ...GUARDS_MOVING };
const shapes: Record<Moving, () => Piece> = {
  ...GARDEN_SHAPES, ...GUARD_SHAPES,
  rotor: () => { const k = new Kit(); k.m.add('cylinder', '#ef8b70', { rx: Math.PI / 2, sx: 6, sy: 7, sz: 6 }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.m.add('box', CREAM, { x: -Math.sin(a) * 30, y: Math.cos(a) * 30, z: 1, rz: a, sx: 9, sy: 50, sz: 2 }).add('box', '#ef8b70', { x: -Math.sin(a) * 52, y: Math.cos(a) * 52, z: 1.4, rz: a, sx: 9.2, sy: 7, sz: 2 }); } return k.build(); },
  gem: () => { const k = new Kit(); k.put(gemModel(), 0, 0, 0, 23); return k.build(); },
};
const made = new Map<Moving, Piece>(), once = (what: Moving) => () => { let p = made.get(what); if (!p) made.set(what, (p = shapes[what]())); return p; };
/** Each one is made only once, for all that turn. */
export const moving = Object.fromEntries((Object.keys(shapes) as Moving[]).map((what) => [what, once(what)])) as Record<Moving, () => Piece>;
export const MOVERS = Object.keys(shapes) as Moving[];
/** Something that moves: what, where it is, which way its thing looks, a number to tell it apart and, of a windmill, on how many sides there is wind. `level` is of what defends. */
export interface Turning { what: Moving; x: number; y: number; z: number; turn: number; seed: number; wind: number; level: number }
/** Where a turret looks, as the angles of a match, and how much its last shot still pushes it back, from 0 to 1. */
export interface Aim { a: number; kick: number }
/** Puts one of them as it is at a moment. */
export function pose(d: THREE.Object3D, { what, x, y, z, turn, seed, wind, level }: Turning, t: number, still: boolean, aim?: Aim) {
  d.position.set(x, y, z); d.rotation.set(0, turn, 0, 'YXZ'); d.scale.setScalar(1); if (what === 'rotor') d.rotation.z = (still ? 0.4 : t * (0.7 + wind * 0.42)) + seed; else if (what === 'gem') { if (!still) { d.position.y += Math.sin(t * 1.4 + seed) * 3; d.rotation.y += t * 0.7 + seed; } }
  else if (what === 'puzzle') { d.scale.setScalar(0.94 + level * 0.06); d.rotation.y += still ? 0 : Math.sin(t * 0.8 + seed) * 0.7; }
  // On their own they look from side to side.
  else if (what === 'barrel' || what === 'pot') { const ry = aim ? Math.PI / 2 - aim.a : turn + (still ? 0 : Math.sin(t * 0.45 + seed) * 0.9), back = (aim?.kick ?? 0) * 6; d.scale.setScalar(0.94 + level * 0.06); d.rotation.y = ry; d.position.x -= Math.sin(ry) * back; d.position.z -= Math.cos(ry) * back; }
  else { const p = gardenPose(what, still ? 0 : t, still ? 0 : seed); d.position.y += p.y ?? 0; d.rotation.x = p.rx ?? 0; d.rotation.y += p.ry ?? 0; d.scale.y = p.tall ?? 1; }
}

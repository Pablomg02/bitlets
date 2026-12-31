/** What the shop sells, as shapes: the same cut paper as the rest. None of it changes the outline of a body beyond what the free ones have. */
import * as THREE from 'three';
import type { ExtraId, Eyes, Hat, Shape } from '@bitlets/shared';
import { Mesher, color, mix, model, type Point } from './geometry.ts';
import { PALETTE } from './palette.ts';

const INK = PALETTE.ink, TAU = Math.PI * 2, WHITE = '#ffffff';
/** Where stripes are cut: from one end to the other, so far apart. */
const every = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step + 1e-6) + 1 }, (_, i) => from + i * step);
const band = (v: number, from: number, step: number) => Math.floor((v - from) / step);
/** A flat shape with its edges bevelled, standing up. `y` goes down, as in the outlines. */
const plateOf = (points: readonly (readonly [number, number])[], depth: number, bevel = 0.12) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, -y))), { depth, bevelEnabled: true, bevelThickness: bevel * 1.4, bevelSize: bevel, bevelSegments: 1, steps: 1 });

/* ---------- Bodies ---------- */
/** They take the colour of the bit, so here white is that colour and anything darker is a darker tone of it. */
export function soldBody(m: Mesher, s: Shape) {
  const jitter = 0.06, dark = '#6f6a92', pale = '#e2def2';
  if (s === 'cloud') {
    m.add('ico1', WHITE, { y: 0.12, sx: 0.88, sy: 0.86, sz: 0.8, jitter });
    for (const [x, y, z, k] of [[-0.72, -0.28, 0.06, 0.55], [0.74, -0.24, 0, 0.56], [-0.36, -0.42, 0.3, 0.52], [0.38, -0.42, 0.28, 0.54], [0, -0.38, -0.42, 0.56], [-0.42, 0.52, -0.12, 0.5], [0.4, 0.44, -0.06, 0.52]] as const) m.add('ico1', WHITE, { x, y, z, s: k, jitter });
  }
  if (s === 'floppy') {
    m.add(plateOf([[-0.98, -0.94], [0.66, -0.94], [0.98, -0.62], [0.98, 0.94], [-0.98, 0.94]], 0.74, 0.08), WHITE, { z: -0.37, jitter });
    // The shutter, with its window, above, and the label below.
    m.box(-0.08, 0.5, 0.45, 0.98, 0.42, 0.1, pale).box(0.2, 0.57, 0.51, 0.24, 0.28, 0.06, dark).box(0, -0.9, 0.44, 1.42, 0.5, 0.1, pale); for (const y of [-0.76, -0.6]) m.box(0, y, 0.49, 1.1, 0.05, 0.05, dark);
    m.box(0, -0.82, -0.48, 0.56, 0.56, 0.08, pale).box(0.78, -0.86, -0.47, 0.18, 0.18, 0.06, dark);
  }
  if (s === 'monitor') {
    m.box(0, -0.62, 0.22, 2.04, 1.56, 0.62, pale).box(0, -0.42, 0.5, 1.68, 1.2, 0.12, WHITE, { jitter: 0.03 }).box(0, -0.5, -0.36, 1.46, 1.24, 0.7, pale).box(0, -0.36, -0.78, 0.92, 0.86, 0.34, dark);
    m.box(0, -0.96, 0.06, 1.1, 0.2, 0.9, dark).box(0.7, -0.57, 0.55, 0.13, 0.09, 0.06, '#7ef0b0', { jitter: 0 }); for (const x of [-0.66, -0.46, -0.26]) m.box(x, -0.56, 0.54, 0.12, 0.05, 0.04, dark); for (const y of [0.3, 0.12, -0.06]) for (const x of [-0.74, 0.74]) m.box(x, y, -0.3, 0.05, 0.07, 0.5, dark);
  }
  if (s === 'chip') {
    m.add(plateOf([[-0.72, -0.82], [0.72, -0.82], [0.82, -0.72], [0.82, 0.72], [0.72, 0.82], [-0.72, 0.82], [-0.82, 0.72], [-0.82, -0.72]], 0.88, 0.06), WHITE, { z: -0.44, jitter });
    // Pins on every side, a corner that says which way round it goes and a smaller square behind the face.
    for (const v of [-0.54, -0.18, 0.18, 0.54]) for (const s of [-1, 1]) m.box(s * 1.0, v - 0.09, 0, 0.3, 0.17, 0.3, pale).box(s * 1.13, v - 0.09, -0.12, 0.1, 0.17, 0.54, dark).box(v, s > 0 ? 0.86 : -1.12, 0, 0.17, 0.26, 0.3, pale);
    m.box(0, -0.5, 0.46, 1.2, 1.12, 0.1, mix(WHITE, dark, 0.2)).add('cylinder', dark, { x: -0.62, y: 0.62, z: 0.53, rx: Math.PI / 2, sx: 0.09, sy: 0.06, sz: 0.09 });
  }
  if (s === 'pointer') {
    const arrow: [number, number][] = [[-0.72, -1.02], [0.96, 0.4], [0.26, 0.46], [0.6, 0.98], [0.16, 1.1], [-0.16, 0.6], [-0.72, 0.94]];
    m.add(plateOf(arrow, 0.74, 0.12), WHITE, { x: 0.02, y: 0.08, z: -0.37, jitter }).add(plateOf(arrow, 0.1, 0.17), dark, { x: 0.02, y: 0.08, z: -0.46, jitter });
  }
}

/** Patterns, in darker tones of the colour of the bit. They end where the body does. */
export function pattern(m: Mesher, k: ExtraId<'finish'>) {
  if (k === 'bars') m.slice([0, 1, 0], every(-1.25, 1.25, 0.2)).tint((_x, y) => band(y, -1.25, 0.2) % 2 === 0, '#a59fc4');
  // Nearly full, with a mark for each quarter.
  if (k === 'progress') { const top = 0.42; m.slice([0, 1, 0], [top, ...every(-0.75, 0.3, 0.35).flatMap((y) => [y, y + 0.05])]).tint((_x, y) => y > top, '#7a7599').tint((_x, y) => y < top - 0.05 && every(-0.75, 0.3, 0.35).some((q) => y > q && y < q + 0.05), '#a59fc4'); }
  if (k === 'checker') { const d = 0.46, at = every(-1.4, 1.4, d); m.slice([1, 0, 0], at).slice([0, 1, 0], at).slice([0, 0, 1], at).tint((x, y, z) => (band(x, -1.4, d) + band(y, -1.4, d) + band(z, -1.4, d)) % 2 === 0, '#4a4568'); }
  if (k === 'corrupt') {
    // Some slices have moved, and have lost part of their colour.
    const cuts = [-0.62, -0.4, -0.1, 0.02, 0.3, 0.52], moved: Record<number, [number, string]> = { 1: [0.1, '#8fe6ff'], 3: [-0.12, '#ff9ade'], 5: [0.08, '#a59fc4'] }, slab = (y: number) => cuts.filter((c) => y > c).length; m.slice([0, 1, 0], cuts);
    m.tint((_x, y) => slab(y) in moved, (_x, y) => moved[slab(y)]![1]); const p = m.positions;
    for (let i = 0; i < p.length; i += 9) { const by = moved[slab((p[i + 1]! + p[i + 4]! + p[i + 7]!) / 3)]; if (by) for (const q of [0, 3, 6]) p[i + q]! += by[0]; }
  }
}

/* ---------- Eyes ---------- */
export function soldEyes(m: Mesher, k: Eyes, scared: boolean, angry: boolean) {
  if (k === 'prompt') {
    for (const s of [-1, 1]) m.box(-0.33, s * 0.13 - 0.06, 0.02, 0.44, 0.13, 0.12, INK, { rz: s * -0.62 });
    m.box(0.34, scared ? -0.3 : -0.24, 0.02, scared ? 0.26 : 0.46, 0.13, 0.12, INK);
  }
  if (k === 'crosses') for (const s of [-1, 1]) for (const r of [-1, 1]) m.box(s * 0.34, -0.065, 0.02, scared ? 0.58 : 0.5, 0.13, 0.11, INK, { rz: r * 0.79 });
  if (k === 'webcam') {
    m.add('cylinder', INK, { z: 0.02, rx: Math.PI / 2, sx: 0.47, sy: 0.16, sz: 0.47 }).add('ico3', '#f3f1ff', { z: 0.1, sx: 0.36, sy: 0.36, sz: 0.12 }).add('ico3', '#4a55d8', { z: 0.17, sx: 0.25, sy: 0.25, sz: 0.1 }).add('ico3', INK, { z: 0.22, s: scared ? 0.09 : 0.15, sz: 0.08 }).add('ico1', WHITE, { x: 0.1, y: 0.11, z: 0.27, s: 0.06 });
    m.add('ico1', '#7ef0b0', { x: 0.5, y: 0.34, z: 0.06, s: 0.08 }); if (angry) m.box(0, 0.36, 0.14, 0.86, 0.14, 0.16, INK, { rz: -0.14 });
  } else if (angry) for (const s of [-1, 1]) m.box(s * 0.33, 0.3, 0.1, 0.5, 0.12, 0.14, INK, { rz: s * 0.42 });
}

/* ---------- Hats: they stand on y = 0 ---------- */
export function soldHat(m: Mesher, k: Hat) {
  if (k === 'cone') m.box(0, -0.1, 0, 1.24, 0.13, 1.24, '#e2592c').add('cone6', '#ff7d3a', { y: 0.52, sx: 0.5, sy: 1.14, sz: 0.5 }).add('cylinder', '#fff8ee', { y: 0.32, sx: 0.4, sy: 0.17, sz: 0.4 }).add('cylinder', '#fff8ee', { y: 0.62, sx: 0.27, sy: 0.14, sz: 0.27 });
  if (k === 'mug') {
    m.add('cylinder', '#fff6e6', { y: 0.32, sx: 0.5, sy: 0.78, sz: 0.5 }).add('cylinder', '#5b3a34', { y: 0.71, sx: 0.42, sy: 0.03, sz: 0.42 }).add('cylinder', '#7a6aa8', { y: 0.24, sx: 0.515, sy: 0.2, sz: 0.515 }).add('torus', '#fff6e6', { x: 0.58, y: 0.32, s: 0.25, sz: 0.9 });
    // It has spilt a little.
    m.box(-0.28, 0.28, 0.42, 0.12, 0.42, 0.08, '#5b3a34', { ry: -0.6 }).add('ico0', '#5b3a34', { x: -0.3, y: 0.22, z: 0.44, s: 0.1 });
  }
  if (k === 'plant') {
    m.add('cylinder', '#c9684c', { y: 0.14, sx: 0.42, sy: 0.42, sz: 0.42 }).add('cylinder', '#e0805f', { y: 0.38, sx: 0.5, sy: 0.15, sz: 0.5 }).add('cylinder', '#5b3a34', { y: 0.46, sx: 0.4, sy: 0.03, sz: 0.4 });
    // Nobody waters it: some leaves are fine, one has given up.
    for (const [a, tilt, long, c] of [[-1.45, 0.62, 0.92, '#3fae74'], [1.3, 0.5, 0.92, '#58c489'], [0.1, 0.2, 0.88, '#4cc07f'], [-0.5, 0.42, 0.82, '#58c489'], [3.2, 0.5, 0.8, '#3fae74']] as const) m.add('cone4', c, { x: Math.sin(a) * long * 0.5 * Math.sin(tilt), z: Math.cos(a) * long * 0.5 * Math.sin(tilt), y: 0.4 + long * 0.42 * Math.cos(tilt), sx: 0.19, sy: long, sz: 0.19, rx: Math.cos(a) * tilt, rz: -Math.sin(a) * tilt });
    m.box(0.36, 0.5, 0.2, 0.09, 0.34, 0.07, '#d8b04a', { rz: -0.7 }).box(0.58, 0.32, 0.22, 0.17, 0.4, 0.05, '#e6c25c', { rz: 0.25 });
  }
  if (k === 'tinfoil') m.add('ico1', '#d5dcec', { y: 0.02, sx: 0.86, sy: 0.5, sz: 0.8, jitter: 0.16 }).add('cone6', '#e6ebf7', { y: 0.54, z: -0.06, sx: 0.44, sy: 0.74, sz: 0.44, rx: -0.12, jitter: 0.16 }).add('ico0', '#f4f7ff', { x: 0.03, y: 0.95, z: -0.14, s: 0.12 }).add('cylinder', '#b4bdd4', { y: -0.12, sx: 0.94, sy: 0.1, sz: 0.88, jitter: 0.16 });
  if (k === 'fan') { m.add('cylinder', '#5a5480', { y: 0.12, sx: 0.12, sy: 0.4, sz: 0.12 }).add('cylinder', '#ffcf4a', { y: 0.36, sx: 0.2, sy: 0.18, sz: 0.2 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.box(Math.sin(a) * 0.62, 0.31, Math.cos(a) * 0.62, 0.42, 0.07, 0.9, i ? '#7fdcf2' : '#dff8ff', { ry: a, rz: 0.32 }); } }
  if (k === 'anvil') {
    const A = '#7d7aa6', B = '#a7a4cf', C = '#5a5480';
    m.box(0, -0.08, 0, 1.1, 0.2, 0.72, C).box(0, 0.12, 0, 0.62, 0.3, 0.44, A).box(-0.06, 0.4, 0, 1.36, 0.34, 0.62, A).box(-0.06, 0.72, 0, 1.36, 0.07, 0.62, B).add('cone4', A, { x: 0.94, y: 0.58, rz: -Math.PI / 2, sx: 0.24, sy: 0.62, sz: 0.34 }).box(-0.5, 0.75, 0, 0.18, 0.05, 0.18, C);
  }
  if (k === 'spinner') for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.add('ico1', mix('#ffffff', '#6d5fc0', i / 8), { x: Math.sin(a) * 0.72, y: 0.62, z: Math.cos(a) * 0.72, s: 0.19 - i * 0.012, jitter: 0 }); }
  if (k === 'tophat') m.add('cylinder', '#4b3f8a', { y: 0, sx: 0.98, sy: 0.1, sz: 0.98 }).add('cylinder', '#5d4fa6', { y: 0.52, sx: 0.6, sy: 1.0, sz: 0.6 }).add('cylinder', '#6d5fbb', { y: 1.03, sx: 0.63, sy: 0.06, sz: 0.63 }).add('cylinder', '#ffcf4a', { y: 0.17, sx: 0.63, sy: 0.2, sz: 0.63 }).add('octahedron', '#fff3c4', { y: 0.17, z: 0.62, sx: 0.17, sy: 0.17, sz: 0.08, jitter: 0 });
}
/** Some hats turn: the fan all the time, and the one that waits by steps, like any other that has ever made somebody wait. */
export const turnOf = (k: Hat, t: number) => (k === 'fan' ? t * 14 : k === 'spinner' ? (Math.floor(t * 9) * TAU) / 8 : 0);

/* ---------- Paints for weapons ---------- */
/** Dark, middle and light parts, as with the skins that are found. What shines stays as it is. */
const PAINTS: Record<ExtraId<'paint'>, readonly [string, string, string]> = {
  beige: ['#a59a80', '#e3d8ba', '#f7f0dc'], cardboard: ['#a06f43', '#cf9f69', '#ecd0a0'], hazard: ['#40396c', '#ffcc33', '#ffcc33'], blueprint: ['#2546b8', '#3f6ff0', '#eaf2ff'], rgb: ['#4a4470', '#ffffff', '#ffffff'], gold: ['#b87a14', '#ffbe2e', '#ffdf7a'],
};
export const isPaint = (k: string): k is ExtraId<'paint'> => Object.hasOwn(PAINTS, k);
export function painterOf(k: ExtraId<'paint'>): (c: string) => string {
  const [dark, middle, light] = PAINTS[k], flat = k === 'hazard' || k === 'rgb';
  return (c) => { const { r, g, b } = color(c), l = 0.3 * r + 0.59 * g + 0.11 * b; return l < (flat ? 0.45 : 0.5) ? dark : flat || l < 0.78 ? mix(middle, light, flat ? 0 : Math.max(0, l - 0.5)) : light; };
}
const wheel = new THREE.Color();
const hue = (h: number) => `#${wheel.setHSL(h - Math.floor(h), 0.95, 0.66).getHexString()}`;
/** What goes over the tones, before the hand is there. */
export function decorate(m: Mesher, k: ExtraId<'paint'>) {
  const all = () => true;
  if (k === 'hazard') { const n: Point = [0, 0.7071, 0.7071], d = 0.2, from = -1.4; m.slice(n, every(from, 2.4, d)).tint((_x, y, z) => band((y + z) * 0.7071, from, d) % 2 === 0, '#40396c', '#ffcc33'); }
  if (k === 'rgb') m.slice([0, 0, 1], every(-0.9, 2.6, 0.16)).tint(all, (_x, _y, z) => hue(band(z, -0.9, 0.16) * 0.075), WHITE);
  if (k === 'cardboard') m.slice([0, 0, 1], every(-0.9, 2.6, 0.16)).tint((_x, _y, z) => band(z, -0.9, 0.16) % 2 === 0, '#cdbfae');
  if (k === 'blueprint') m.slice([0, 0, 1], every(-0.9, 2.6, 0.36).flatMap((z) => [z, z + 0.05])).tint((_x, _y, z) => (((z + 0.9) % 0.36) + 0.36) % 0.36 < 0.05, '#86a6ff');
}

/* ---------- What is left behind, and what comes when deleting and uploading. In units of the island ---------- */
/** The arrow of a mouse lying on the ground, with its edge. */
export const arrowModel = () => model('arrow', (m) => {
  const p: [number, number][] = [[7, 0], [-4.5, 5.2], [-2.2, 1.6], [-6.5, 1.8], [-6.5, -1.8], [-2.2, -1.6], [-4.5, -5.2]], lie = (k: number, y: number, c: string) => { for (let i = 1; i < p.length - 1; i++) m.tri([p[0]![0] * k, y, p[0]![1] * k], [p[i]![0] * k, y, p[i]![1] * k], [p[i + 1]![0] * k, y, p[i + 1]![1] * k], c); };
  lie(1.42, 0, INK); lie(1, 0.6, WHITE); m.faceUp();
}, true);
export const binModel = (part: 'bin' | 'lid') => model(`bin:${part}`, (m) => {
  if (part === 'lid') { m.add('cylinder', '#a9c3f0', { y: 1.5, sx: 17, sy: 3, sz: 17 }).box(0, 3, 0, 9, 3.4, 4, '#7fa1dd'); return; }
  m.add('cylinder', '#7fa1dd', { y: 15, sx: 14, sy: 30, sz: 14 }); for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * TAU; m.box(Math.sin(a) * 13.4, 4, Math.cos(a) * 13.4, 3, 21, 2, '#a9c3f0', { ry: a }); } m.add('cylinder', '#2b2350', { y: 30, sx: 12.4, sy: 1, sz: 12.4 });
});
/** The window that nobody wants to see. It looks towards +z. */
export const windowModel = () => model('window', (m) => {
  m.box(0, 0, 0, 58, 38, 4, INK).box(0, 2, 1.4, 54, 34, 4, '#f3f0ff').box(0, 28, 2, 54, 8, 4.4, '#5b7cf0').box(22, 29.5, 3, 6, 5, 4.4, '#ff6a5a').box(-17, 11, 2.4, 11, 11, 4.4, '#ff6a5a', { rz: Math.PI / 4 }).box(-17, 14, 4, 2.4, 6, 4, WHITE).box(-17, 11, 4, 2.4, 2, 4, WHITE);
  m.box(9, 19, 2, 29, 3, 4, '#8f88b8').box(6, 13, 2, 23, 3, 4, '#8f88b8').box(14, 4.5, 2, 17, 6, 4.4, '#d9d2f2').box(14, 7, 2.6, 7, 1.6, 4.4, INK);
}, false, 2);
export const puffModel = () => model('puff', (m) => { m.add('ico1', '#ffffff', { y: 2, sx: 17, sy: 12, sz: 13, jitter: 0.05 }); for (const [x, y, z, s] of [[-17, -2, 0, 10], [17, -1, 1, 11], [-8, -4, 6, 10], [8, -4, 6, 10], [9, 7, -3, 10], [-9, 6, -2, 9]] as const) m.add('ico1', '#eef1ff', { x, y, z, s, jitter: 0.05 }); });
export const saucerModel = () => model('saucer', (m) => {
  m.add('cylinder', '#8f86c4', { sx: 34, sy: 5, sz: 34 }).add('cylinder', '#b9b0ea', { y: 4, sx: 25, sy: 5, sz: 25 }).add('cylinder', '#6b6596', { y: -4, sx: 20, sy: 4, sz: 20 }).add('ico1', '#9ff0ff', { y: 8, sx: 13, sy: 11, sz: 13, jitter: 0.08 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; m.add('ico1', i % 2 ? '#ffcf4a' : '#fff6cf', { x: Math.sin(a) * 31, y: 0, z: Math.cos(a) * 31, s: 3.6, jitter: 0 }); }
});

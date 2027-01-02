/** The shape of what only decorates, besides the first things of things.ts: what is always on sale, what the shelf of the week has and what the house gives for its errands. */
import * as THREE from 'three';
import { COLORS, type Look, type ThingId } from '@bitlets/shared';
import { gooEyes, gooModel, shackleModel } from '../render/big.ts';
import { mix } from '../render/geometry.ts';
import { BODY, bodyModel, boxModel, eyesModel, hatModel, pickModel, vehicleModel, weaponModel, wormModel } from '../render/models.ts';
import { monolithFace } from '../render/monolith.ts';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, LEDS, type Piece } from './kit.ts';
import { small } from './monuments.ts';

const UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2, DARK = '#4d4778', CASE = '#5d5590', LID = '#8f86c4', SLOT = '#352e60', GOLD = '#ffcf4a', AMBER = '#e2a92e', CREAM = P.trim, PIPE = '#6b6596', STEEL = '#e6dff5', PALE = '#d9cdee', WOOD = '#c98c66', PLANK = '#eec19a', CORAL = '#ef8b70', GRASS = '#5fb37f', LEAF = '#7cc98f', PINK = '#ff8fb0', SUN = '#ffd34d';
const around = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.sin(a) * r, Math.cos(a) * r, a, i); } };
/** A flat plate of water, or of anything round, seen from above. */
function disc(k: Kit, x: number, y: number, z: number, r: number, tint: string, n = 10, rim = tint) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; k.m.tri([x, y, z], [x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], i % 2 ? tint : rim, 0.04); } }
/** A bar from one point to another. */
function bar(k: Kit, a: readonly [number, number, number], b: readonly [number, number, number], w: number, tint: string) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), { x: rx, y: ry, z: rz } = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); k.m.add('box', tint, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx, ry, rz, sx: w, sy: l, sz: w }); }
const bloom = (k: Kit, x: number, y: number, z: number, tint: string, s = 5) => k.m.add('ico0', tint, { x, y, z, s, ry: x + z, jitter: 0.08 });
/** A rubber duck that swims towards +z. */
function duck(k: Kit, x: number, z: number, s: number, turn: number, tint = SUN) {
  const sin = Math.sin(turn), cos = Math.cos(turn), at = (ahead: number, aside = 0) => ({ x: x + (sin * ahead + cos * aside) * s, z: z + (cos * ahead - sin * aside) * s });
  k.m.add('ico1', tint, { ...at(0), y: 8 * s, ry: turn, sx: 8.6 * s, sy: 7 * s, sz: 11 * s }).add('cone4', tint, { ...at(-10), y: 11 * s, ry: turn, rx: -0.9, sx: 4 * s, sy: 8 * s, sz: 3 * s }).add('ico1', tint, { ...at(6), y: 18 * s, s: 6.4 * s }).add('cone4', '#ff9035', { ...at(13.4), y: 17 * s, ry: turn, rx: Math.PI / 2, sx: 3.6 * s, sy: 5 * s, sz: 2.2 * s });
  for (const e of [-1, 1]) k.m.add('octahedron', P.ink, { ...at(10.6, e * 3.6), y: 20.4 * s, s: 1.7 * s, jitter: 0 });
}

/** As dark or as light as it was, in the three tones of a stone. */
function carved(g: THREE.BufferGeometry, [dark, mid, light]: readonly [string, string, string]): THREE.BufferGeometry {
  const c = g.clone(), a = (c.attributes.color as THREE.BufferAttribute).array as Uint8Array, d = new THREE.Color(dark), m = new THREE.Color(mid), l = new THREE.Color(light), o = new THREE.Color();
  for (let i = 0; i < a.length; i += 4) { const v = (a[i]! * 0.3 + a[i + 1]! * 0.59 + a[i + 2]! * 0.11) / 255; if (v < 0.5) o.copy(d).lerp(m, v * 2); else o.copy(m).lerp(l, (v - 0.5) * 2); a[i] = o.r * 255; a[i + 1] = o.g * 255; a[i + 2] = o.b * 255; }
  return c;
}
const MARBLE = ['#7f78ac', '#cfc8e6', '#ffffff'] as const, GILT = ['#b9762a', '#ffc23d', '#ffeaa0'] as const;
const SOMEBODY: Look = { shape: 'ball', color: 0, eyes: 'dots', hat: 'none' };

export const GARDEN: Partial<Record<ThingId, (k: Kit, kind: number, who?: Look) => void>> = {
  /* ---------- Always on sale ---------- */
  fence(k) { for (const y of [9, 22]) k.m.box(0, y, -1, 40, 4, 3, PLANK); for (let i = 0; i < 4; i++) { const x = -15 + i * 10; k.m.box(x, 0, 1.6, 6.6, 29, 3.2, CREAM).add('cone4', CREAM, { x, y: 31.5, z: 1.6, ry: Math.PI / 4, sx: 4.7, sy: 5, sz: 2.3 }); } },
  vegetables(k) {
    k.m.box(0, 0, 0, 74, 9, 74, WOOD).box(0, 8, 0, 66, 2.4, 66, '#8a6458'); for (const s of [-1, 1]) for (const q of [-1, 1]) k.m.box(s * 35, 0, q * 35, 7, 13, 7, '#a8776a');
    for (let i = 0; i < 4; i++) { const x = -24 + i * 16; k.m.add('ico0', '#93d6a0', { x, y: 14, z: 23, sx: 7.4, sy: 5.4, sz: 7.4, ry: i, jitter: 0.09 }).add('ico0', i % 2 ? '#c7a8f2' : '#bfe6a4', { x, y: 17, z: 23, s: 4.6, ry: i * 2, jitter: 0.08 }); k.m.add('cylinder', '#ff9a4a', { x, y: 12, z: 3, sx: 3.4, sy: 5, sz: 3.4 }); for (const a of [-0.5, 0, 0.5]) k.m.add('cone4', GRASS, { x: x + a * 7, y: 21, z: 3, rz: -a, sx: 1.9, sy: 14, sz: 1.9 }); }
    // Tomatoes on their canes, behind, so that they hide nothing.
    for (const x of [-22, 0, 22]) { k.m.box(x, 9, -22, 2.4, 41, 2.4, PLANK).add('ico0', GRASS, { x, y: 23, z: -22, sx: 9, sy: 11, sz: 8, ry: x, jitter: 0.08 }).add('ico0', LEAF, { x: x + 2, y: 38, z: -21, sx: 7, sy: 9, sz: 7, ry: x + 1, jitter: 0.08 }); for (const [dx, y] of [[-6, 21], [6, 29], [-3, 38]] as const) bloom(k, x + dx, y, -14.5, '#f2604e', 3.7); }
    k.m.box(-23, 0, 41, 2.6, 21, 2.6, WOOD).box(-23, 14, 42.6, 17, 10, 2, CREAM); k.m.add('cone4', '#ff9a4a', { x: -23, y: 18, z: 44.2, rz: Math.PI, sx: 2, sy: 6, sz: 1 });
  },
  bulbs(k) {
    for (const x of [-72, 72]) { k.m.add('cylinder', WOOD, { x, y: 8, sx: 12, sy: 16, sz: 12 }).add('cylinder', '#8a6458', { x, y: 16, sx: 10, sy: 1.6, sz: 10 }).box(x, 8, 0, 5, 88, 5, P.trunk).add('ico0', GRASS, { x: x - 6, y: 19, z: 4, s: 6, jitter: 0.08 }).add('ico0', LEAF, { x: x + 6, y: 19, z: 5, s: 5, jitter: 0.08 }).add('ico0', GOLD, { x, y: 98, s: 4.4 }); bloom(k, x, 23, 7, '#ff9d8a', 3.6); }
    const at = (i: number) => { const u = i / 9; return [-72 + u * 144, 92 - Math.sin(u * Math.PI) * 25, 0] as const; }; for (let i = 0; i < 9; i++) bar(k, at(i), at(i + 1), 1.7, P.ink);
    for (let i = 1; i < 9; i++) { const [x, y] = at(i); k.m.box(x, y - 5, 0, 3.4, 5, 3.4, P.dark); k.g.add('ico0', i % 2 ? '#fff1b8' : '#ffd98a', { x, y: y - 10.5, s: 6.6, ry: i, jitter: 0 }); } for (const [x, y] of [[-44, 1.4], [0, 1.7], [44, 2]] as const) k.pool(x, 6, 82, '#5e4220', y);
  },
  statue(k, _, who = SOMEBODY) {
    // One's own bit, in marble on a pedestal, with a coin at its feet.
    const spec = BODY[who.shape], s = 27, y = 46 + 1.02 * s, lean = -0.12; k.m.box(0, 0, 0, 74, 6, 74, PALE).box(0, 6, 0, 62, 5, 62, CREAM).box(0, 11, 0, 50, 29, 50, '#efe6f7').box(0, 40, 0, 58, 6, 58, CREAM).box(0, 20, 25.4, 30, 12, 2, GOLD); for (const x of [-25, 25]) for (const z of [-25, 25]) k.m.box(x, 11, z, 5, 29, 5, PALE);
    k.put(carved(bodyModel(who.shape, who.finish), MARBLE), 0, y, 0, s, [lean, 0, 0]); k.put(carved(eyesModel(who.eyes, 'calm'), MARBLE), 0, y + (spec.face[1] + 0.06) * s, spec.face[0] * s, s, [lean - spec.face[2], 0, 0]); if (who.hat !== 'none') k.treasure(carved(hatModel(who.hat), GILT), 0, y + spec.top * s, 0, s, [lean, 0, 0]);
    k.m.add('cylinder', COLORS[who.color] ?? COLORS[0]!, { x: 21, y: 55, z: 22, rx: Math.PI / 2 - 0.25, ry: -0.3, sx: 9, sy: 3, sz: 9 }); k.led(0, 23, 27, 22, 5, '#fff4d0', false); k.pool(0, 8, 112, '#c98a2a');
  },

  /* ---------- On the shelf of the week ---------- */
  sunflowers(k, kind) {
    k.m.add('cylinder', '#a8776a', { y: 3, sx: 17, sy: 6, sz: 15 }).add('cylinder', '#8a6458', { y: 6.4, sx: 15, sy: 1.6, sz: 13 });
    for (const [x, z, h, turn] of [[-9, 3, 46, -0.3], [8, -3, 62, 0.25], [6, 7, 34, 0.5]] as const) { const y = h + (kind % 2) * 3; k.m.box(x, 5, z, 2.8, y - 5, 2.8, GRASS).add('cone4', LEAF, { x: x + 5, y: y * 0.46, z, rz: -1.1, sx: 3.4, sy: 12, sz: 1.6 }).add('cone4', LEAF, { x: x - 5, y: y * 0.6, z, rz: 1.1, sx: 3.4, sy: 12, sz: 1.6 });
      const fx = Math.sin(turn), fz = Math.cos(turn); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.m.add('cone4', i % 2 ? SUN : '#ffbf3a', { x: x + Math.cos(a) * 9 * fz + fx * 2, y: y + Math.sin(a) * 9, z: z - Math.cos(a) * 9 * fx + fz * 2, ry: turn, rz: a - Math.PI / 2, sx: 3.5, sy: 9, sz: 1.5 }); } k.m.add('cylinder', '#7a4a3a', { x: x + fx * 3, y, z: z + fz * 3, rx: Math.PI / 2, ry: 0, rz: -turn, sx: 6.6, sy: 3.4, sz: 6.6 }); }
  },
  mailbox(k) {
    k.m.box(0, 0, 0, 15, 4, 15, PALE).box(0, 4, 0, 6, 34, 6, WOOD).box(0, 36, -1, 24, 3, 32, '#3f78c4').box(0, 39, -1, 22, 11, 31, '#5f98da').add('cylinder', '#5f98da', { y: 50, z: -1, rx: Math.PI / 2, sx: 11, sy: 31, sz: 11 }).box(0, 41, 15, 18, 15, 1.6, '#3f78c4');
    k.m.box(-3, 46, 17, 15, 10, 3, CREAM, { rz: 0.12 }).add('octahedron', CORAL, { x: -3, y: 51, z: 19, s: 2.6 }).box(13, 46, -6, 2.4, 20, 2.4, CORAL).box(13, 60, -1.6, 2.4, 7, 11, CORAL); for (const [x, c] of [[-9, '#ff9d8a'], [9, SUN]] as const) { k.m.add('cone4', GRASS, { x, y: 5, z: 7, s: 3.4, sy: 9 }); bloom(k, x, 11, 7, c, 3.8); }
  },
  flamingo(k) {
    // Of plastic, and with sunglasses, as it should be.
    k.m.add('cylinder', LEAF, { y: 1.6, sx: 17, sy: 3.2, sz: 14 }).box(-3, 2, 0, 1.8, 27, 1.8, P.metal).box(5, 2, -2, 1.8, 27, 1.8, P.metal).add('ico1', PINK, { y: 34, sx: 15, sy: 10.5, sz: 10 }).add('cone4', '#ff6f9c', { x: -15, y: 36, rz: 1.25, sx: 5, sy: 14, sz: 4 }).add('ico0', '#ffb3c8', { x: -3, y: 37, z: 7, sx: 10, sy: 6, sz: 4 });
    for (const [a, b] of [[[11, 37, 0], [19, 47, 0]], [[19, 46, 0], [14, 58, 0]], [[14, 57, 0], [18, 66, 0]]] as const) bar(k, a, b, 5, PINK); k.m.add('ico1', PINK, { x: 20, y: 67, sx: 6.4, sy: 5.4, sz: 5 }).add('cone4', CREAM, { x: 27, y: 64, rz: -2, sx: 2.8, sy: 8, sz: 2.8 }).add('cone4', P.ink, { x: 30, y: 61.4, rz: -2.5, sx: 2, sy: 6, sz: 2 }).box(22, 69, 0, 2, 1.6, 12, P.ink, { jitter: 0 }); for (const z of [-3.4, 3.4]) k.m.add('cylinder', P.ink, { x: 24.6, y: 68, z, rz: Math.PI / 2 - 0.2, sx: 3.2, sy: 1.6, sz: 3.2, jitter: 0 }).add('octahedron', '#ffcf4a', { x: 25.8, y: 69, z: z + 0.8, s: 0.9, jitter: 0 });
  },
  hammock(k) {
    for (const s of [-1, 1]) { k.m.box(s * 52, 0, 0, 10, 4, 26, P.trunk); bar(k, [s * 46, 3, 0], [s * 56, 58, 0], 6, P.trunk); k.m.add('ico0', GOLD, { x: s * 56.5, y: 60, s: 4 }); }
    const n = 8, at = (i: number, z: number) => { const u = i / n, x = -38 + u * 76, sag = Math.sin(u * Math.PI); return [x, 42 - sag * 25 + Math.abs(z) * 0.3 * sag, z * (0.35 + sag * 0.65)] as const; }; for (let i = 0; i < n; i++) for (const [a, b] of [[-17, 0], [0, 17]] as const) { const c = i % 2 ? CREAM : '#79c3bb'; k.m.quad(at(i, b), at(i + 1, b), at(i + 1, a), at(i, a), c, 0.03).quad(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), mix(c, P.dark, 0.16), 0.03); }
    for (const s of [-1, 1]) for (const z of [-6, 6]) bar(k, [s * 55, 50, 0], [s * 38, 42, z], 1.6, CREAM); k.m.box(-22, 27, 0, 15, 6, 18, '#ffd66b', { rz: -0.55 });
  },
  swing(k) { for (const x of [-50, 50]) { for (const z of [-27, 27]) bar(k, [x, 0, z], [x * 0.96, 86, 0], 5.6, CORAL); k.m.box(x * 0.98, 32, 0, 4, 4, 38, CREAM); } k.m.add('cylinder', CORAL, { y: 86, rz: Math.PI / 2, sx: 4, sy: 108, sz: 4 }); for (const x of [-54, 54]) k.m.add('ico0', GOLD, { x, y: 86, s: 5 }); for (const x of [-8, 8]) k.m.add('cylinder', '#a8cf9a', { x: x * 1.4, y: 0.8, z: 2, sx: 20, sy: 1.6, sz: 13 }); },
  campfire(k) {
    k.m.add('cylinder', '#8a6458', { y: 1, sx: 26, sy: 2, sz: 26 }).add('cylinder', '#4a4058', { y: 2, sx: 19, sy: 2, sz: 19 }); around(9, 23, (x, z, a, i) => k.m.add('ico0', i % 2 ? P.rock : mix(P.rock, P.dark, 0.16), { x, y: 4, z, sx: 7.4, sy: 6, sz: 6.4, ry: a, jitter: 0.08 }));
    around(4, 8, (x, z, a) => bar(k, [x * 1.7, 3, z * 1.7], [-x * 0.2, 19, -z * 0.2], 5, a > 3 ? '#8a5f54' : P.trunk), 0.5); k.g.add('ico0', '#ff7a3d', { y: 6, sx: 12, sy: 3.4, sz: 12, jitter: 0 });
    // Somewhere to sit, and something to toast.
    for (const [x, z, ry] of [[-31, 8, 0.25], [31, 8, -0.25]] as const) k.m.add('cylinder', WOOD, { x, y: 7, z, rx: Math.PI / 2, rz: -ry, sx: 7, sy: 34, sz: 7 }).add('cylinder', PLANK, { x: x + Math.sin(ry) * 17.4, y: 7, z: z + Math.cos(ry) * 17.4, rx: Math.PI / 2, rz: -ry, sx: 5, sy: 1.6, sz: 5 });
    bar(k, [-27, 15, -8], [-3, 33, 2], 1.6, PLANK); k.m.box(-4, 30, 2, 7, 7, 7, '#ffffff', { rz: 0.5 }); k.pool(0, 0, 128, '#e07a2e');
  },
  duckpool(k) {
    for (const [y, r, c] of [[6, 48, CORAL], [15, 50, CREAM]] as const) k.m.add(new THREE.TorusGeometry(r, 6.6, 6, 16), c, { y, rx: Math.PI / 2, jitter: 0.03 }); around(8, 50, (x, z, a) => k.m.box(x, 15, z, 14, 7.4, 15, '#79c3bb', { ry: a, rz: 0 })); disc(k, 0, 15.6, 0, 46, P.water, 14, P.shallow);
    // One has had enough of swimming.
    duck(k, 44, 46, 0.72, 0.5); k.m.add('torus', PINK, { x: -46, y: 6, z: 47, rx: Math.PI / 2 - 0.15, s: 12, sz: 22 }).add('torus', CREAM, { x: -46, y: 6, z: 47, rx: Math.PI / 2 - 0.15, rz: 0.4, sx: 12.3, sy: 4, sz: 20 });
  },
  arcade(k) {
    const A = '#7a5ac8', B = '#9a7be6'; k.m.box(0, 0, -1, 36, 5, 34, P.ink).box(0, 5, -3, 32, 29, 28, A).box(0, 34, -8, 32, 30, 18, A).box(0, 64, -4, 35, 13, 27, A).box(0, 77, -4, 37, 3, 29, B); for (const s of [-1, 1]) k.m.box(s * 17, 5, -3, 3, 72, 31, B).box(s * 17, 34, 11, 3, 5, 8, B);
    // The shelf with the stick and the buttons, and the screen leaning back.
    k.m.box(0, 32, 9, 31, 5, 14, DARK, { rx: 0.16 }).box(-8, 36, 9, 2, 8, 2, STEEL).add('ico1', CORAL, { x: -8, y: 46, z: 9, s: 3.4 }); for (const [x, c] of [[3, GOLD], [9, '#7ef0b0']] as const) k.m.add('cylinder', c, { x, y: 38, z: 9 + (x - 6) * 0.5, sx: 2.5, sy: 2, sz: 2.5, jitter: 0 });
    k.m.box(0, 38, 1, 29, 25, 3, P.ink, { rx: -0.16 }); const at = (x: number, y: number) => [x, 40 + y, 4.6 - y * 0.16] as const, dot = (x: number, y: number, w: number, h: number, c: string) => k.g.quad(at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), c, 0);
    dot(-12, 0, 24, 20, '#1d2a55'); for (const [row, line] of ['0010100', '0111110', '1101011', '1111111', '1010101'].entries()) for (const [i, c] of [...line].entries()) if (c === '1') k.g.quad([-7 + i * 2, 54.2 - row * 2, 3.2 + row * 0.32], [-5.1 + i * 2, 54.2 - row * 2, 3.2 + row * 0.32], [-5.1 + i * 2, 56.1 - row * 2, 2.9 + row * 0.32], [-7 + i * 2, 56.1 - row * 2, 2.9 + row * 0.32], '#7ef0b0', 0);
    k.g.quad([-2, 41.4, 5], [2, 41.4, 5], [2, 43.4, 4.7], [-2, 43.4, 4.7], '#ffcf4a', 0); k.led(0, 66.4, 10, 29, 8.6, '#ffe48a', false); for (let i = 0; i < 5; i++) k.led(-10 + i * 5, 68.6, 10.4, 3, 4, i % 2 ? CORAL : '#7a5ac8', false); for (const x of [-5, 5]) k.led(x, 15, 11.6, 5, 8, '#ffcf4a'); k.pool(0, 30, 58, '#5a46c8');
  },
  telescope(k) {
    k.m.add('cylinder', PALE, { y: 3, sx: 38, sy: 6, sz: 38 }).add('cylinder', CREAM, { y: 7, sx: 33, sy: 3, sz: 33 }); around(3, 21, (x, z) => bar(k, [x, 8, z], [x * 0.12, 48, z * 0.12], 4.6, WOOD), 0.5); k.m.add('cylinder', GOLD, { y: 49, sx: 7, sy: 7, sz: 7 });
    k.m.box(-22, 8, 20, 17, 12, 14, P.crate2).box(-22, 20, 20, 19, 2, 16, WOOD).box(-22, 22, 21, 13, 1, 10, '#2f3569', { ry: 0.2 }); for (const [x, z] of [[-25, 19], [-20, 23], [-19, 18]] as const) k.m.box(x, 23, z, 1.6, 0.6, 1.6, '#fff1b8', { jitter: 0 });
  },
  fountain(k) {
    const ring = (r: number, h: number, c: string, y = 0) => around(8, r, (x, z, a) => k.m.box(x, y, z, r * 0.9, h, 9, c, { ry: a, rz: 0 }), TAU / 16); k.m.add('cylinder', PALE, { y: 2, sx: 58, sy: 4, sz: 58 }); ring(48, 17, CREAM, 3); ring(48.5, 4, PALE, 19); disc(k, 0, 15.5, 0, 47, P.water, 14, P.shallow);
    k.m.add('cylinder', PALE, { y: 20, sx: 15, sy: 16, sz: 15 }).add('cylinder', CREAM, { y: 38, sx: 8, sy: 24, sz: 8 }).add(new THREE.CylinderGeometry(30, 10, 10, 10), CREAM, { y: 52, jitter: 0.03 }).add(new THREE.TorusGeometry(29, 3, 5, 12), PALE, { y: 57, rx: Math.PI / 2 }); disc(k, 0, 57.8, 0, 28, P.shallow, 10, P.water); k.m.add('cylinder', GOLD, { y: 62, sx: 6, sy: 10, sz: 6 });
    // What falls over the edge of the bowl.
    around(6, 31, (x, z, a) => { const c = Math.cos(a) * 5, s = Math.sin(a) * 5, f = 1.18; for (const d of [1, -1]) k.c.quad([x - c * d, 57, z + s * d], [x * f - c * d, 16, z * f + s * d], [x * f + c * d, 16, z * f - s * d], [x + c * d, 57, z - s * d], '#bfeaff', 0.02); k.m.add('ico0', '#ffffff', { x: x * f, y: 16.4, z: z * f, sx: 6.4, sy: 2, sz: 6.4, ry: a }); }, 0.3);
    around(4, 40, (x, z) => k.g.add('octahedron', '#c4f4ff', { x, y: 17.4, z, sx: 3, sy: 1.4, sz: 3, jitter: 0 }), 0.6); k.pool(0, 0, 122, '#3f8fd0', 20).pool(0, 0, 130, '#2f6fa8');
  },
  stage(k) {
    // Racks lying down for a floor, and others for loudspeakers.
    for (let i = 0; i < 4; i++) { const x = -57 + i * 38; k.m.box(x, 0, 6, 37, 15, 100, CASE).box(x, 15, 6, 38, 3, 102, LID).box(x, 3, 56.4, 31, 9, 1.6, SLOT); for (let q = 0; q < 4; q++) k.led(x - 10 + q * 6.4, 5.6, 57.8, 3.8, 3.8, LEDS[(i + q) % 3]!); }
    for (const s of [-1, 1]) { const x = s * 58; k.m.box(x, 18, -18, 38, 66, 32, DARK).box(x, 84, -18, 41, 4, 35, LID); for (const [y, r] of [[38, 13], [66, 9]] as const) k.m.add('cylinder', LID, { x, y, z: -1.4, rx: Math.PI / 2, sx: r + 2, sy: 3, sz: r + 2 }).add('cylinder', P.ink, { x, y, z: 0, rx: Math.PI / 2, sx: r, sy: 3, sz: r }).add('ico0', '#b49be2', { x, y, z: 1, sx: r * 0.42, sy: r * 0.42, sz: 3 }); k.led(x, 79, -1.6, 24, 2.8, s < 0 ? '#7df3ff' : '#ff9ad0', false); }
    for (const x of [-76, 76]) k.m.box(x, 18, -38, 5, 92, 5, STEEL); k.m.box(0, 106, -38, 158, 6, 6, STEEL); for (const [i, x] of [-48, -16, 16, 48].entries()) { k.m.add('cylinder', P.ink, { x, y: 100, z: -32, rx: 0.7, sx: 6, sy: 10, sz: 6 }); k.g.add('ico0', ['#ffcf5a', '#ff9ad0', '#7df3ff', '#7ef0b0'][i]!, { x, y: 96.4, z: -29, s: 4.8, jitter: 0 }); }
    // A floppy disk as big as a wall, a microphone and a keyboard.
    k.m.box(0, 26, -37, 62, 62, 4, '#5f98da').box(0, 30, -34.6, 42, 26, 2, CREAM).box(4, 68, -34.6, 32, 20, 2, STEEL).box(10, 70, -33.4, 8, 15, 1.4, '#5f98da'); k.m.add('cylinder', P.ink, { x: -14, y: 19.4, z: 30, sx: 8, sy: 3, sz: 8 }).box(-14, 20, 30, 2, 34, 2, STEEL).add('ico1', '#d5dcee', { x: -14, y: 57, z: 31, s: 4.6 });
    for (const x of [4, 32]) bar(k, [x, 18, 26], [36 - x, 41, 26], 2.6, PIPE); k.m.box(18, 41, 26, 42, 5, 15, P.ink); for (let i = 0; i < 7; i++) k.m.box(0.6 + i * 5.8, 46, 27.6, 5, 1.6, 10, i % 3 === 1 ? '#c9a4ff' : CREAM, { jitter: 0.02 }); k.pool(0, 60, 130, '#6a46c0').pool(0, 20, 84, '#8a5ad0', 19);
  },
  dish(k) {
    k.m.box(0, 0, 0, 92, 6, 92, PALE).add('cylinder', CREAM, { y: 12, sx: 30, sy: 14, sz: 30 }); around(4, 24, (x, z) => bar(k, [x, 16, z], [x * 0.35, 66, z * 0.35], 5, STEEL), Math.PI / 4); for (const [y, r] of [[36, 17], [54, 12]] as const) around(4, r * 0.72, (x, z, a) => k.m.box(x, y, z, r * 1.42, 3, 3, PIPE, { ry: a })); k.m.add('cylinder', DARK, { y: 69, sx: 12, sy: 10, sz: 12 });
    k.m.box(32, 6, 24, 26, 30, 22, LID).box(32, 36, 24, 29, 4, 25, CORAL); for (let i = 0; i < 3; i++) for (let q = 0; q < 2; q++) k.led(25 + i * 7, 15 + q * 9, 35.4, 4.6, 4.6, LEDS[(i + q) % 3]!); k.m.box(-34, 6, 30, 3, 22, 3, WOOD).box(-34, 22, 32, 24, 13, 2, CREAM).box(-34, 27, 33.4, 15, 3, 1, P.ink, { jitter: 0 }); k.pool(10, 40, 84, '#3f78c4');
  },

  /* ---------- For the errands of the house ---------- */
  wormery(k) {
    // A glass box of earth, and somebody who has come to like it.
    k.m.box(0, 0, 0, 76, 6, 34, WOOD).box(0, 6, -1, 68, 22, 26, '#a8776a').box(0, 6, 12.4, 68, 7, 1, '#7a5548').box(0, 17, 12.4, 68, 4, 1, WOOD).box(0, 28, -1, 68, 3, 26, '#8fce7a'); for (const s of [-1, 1]) k.m.box(s * 36, 6, 0, 5, 30, 33, PLANK); for (const [x, y] of [[-20, 12], [-6, 16], [12, 10], [24, 20]] as const) k.m.add('ico0', P.rock, { x, y, z: 12, sx: 4, sy: 3, sz: 2 });
    for (const [x, y, s, part] of [[14, 24, 12, 'ring'], [3, 27, 12.5, 'band'], [-9, 25, 13, 'ring']] as const) k.put(wormModel(part), x, y, -3, s, [0, Math.PI / 2, 0]); k.put(wormModel('tail'), 24, 24, -3, 12, [0.3, -Math.PI / 2, 0]); k.put(wormModel('head'), -21, 27, 0, 16, [0, -0.5, 0]);
    k.m.box(-21, 47, -1, 13, 2, 13, P.ink, { rz: 0.16 }).box(-21.6, 48, -1, 8.4, 8, 8.4, P.ink, { rz: 0.16 }).box(-21.2, 48.4, -1, 9, 2, 9, CORAL, { rz: 0.16 }); for (const [x, c] of [[30, '#ff9d8a'], [-31, '#fff1b8']] as const) { k.m.add('cone4', GRASS, { x, y: 35, z: 5, s: 3, sy: 9 }); bloom(k, x, 41, 5, c, 4); }
  },
  planter(k) {
    // A box of the island, with flowers where there was something worse.
    k.put(boxModel('chest', true), 0, 3, 0, 1.18); k.put(boxModel('lid', true), 0, 28, -19, 1.18, [-1.75, 0, 0]); k.m.box(0, 0, 0, 70, 3, 36, PALE).box(0, 26, 0, 54, 4, 32, '#8a6458');
    for (let i = 0; i < 9; i++) { const x = -22 + (i % 5) * 11 + (i > 4 ? 5.5 : 0), z = i > 4 ? 9 : -5; k.m.add('cone4', i % 2 ? GRASS : LEAF, { x, y: 36, z, sx: 3.8, sy: 14, sz: 3.8, ry: i }); bloom(k, x, 44 + (i % 3) * 3, z, ['#ff9d8a', '#c7a8f2', '#fff1b8', PINK][i % 4]!, 5.4); } k.m.add('ico0', LEAF, { x: -26, y: 27, z: 17, sx: 7, sy: 9, sz: 4, jitter: 0.08 }).add('ico0', GRASS, { x: 25, y: 25, z: 18, sx: 6, sy: 10, sz: 4, jitter: 0.08 });
  },
  scooter(k) {
    k.put(vehicleModel('scooter'), 0, 3, 0, 1.06, [0, Math.PI / 2, 0]); k.m.box(0, 0, 0, 74, 3, 34, PALE).box(-10, 3, -9, 4, 9, 4, P.metal); k.m.box(34, 29, 0, 14, 12, 20, PLANK).box(34, 40, 0, 16, 2.6, 22, WOOD); for (const [x, y, z, c] of [[31, 47, -6, '#ff9d8a'], [37, 49, 1, '#fff1b8'], [31, 48, 7, '#c7a8f2']] as const) { k.m.add('cone4', GRASS, { x, y: 43, z, s: 4, sy: 8 }); bloom(k, x, y, z, c, 5); }
    for (const [x, c] of [[-27, PINK], [-17, '#fff1b8'], [-6, '#ff9d8a']] as const) { k.m.add('cylinder', CORAL, { x, y: 18, z: 1, sx: 5, sy: 8, sz: 5 }).add('ico0', GRASS, { x, y: 24, z: 1, s: 5, jitter: 0.08 }); bloom(k, x, 29, 1, c, 4); }
  },
  cart(k) {
    for (const x of [-32, -11, 11, 32]) k.m.box(x, 0, 0, 7, 3, 36, WOOD); for (const z of [-11, 11]) k.m.box(0, 3, z, 78, 3, 4, '#aeb4c6'); for (const x of [-17, 17]) for (const z of [-13, 13]) k.m.add('cylinder', DARK, { x, y: 12, z, rx: Math.PI / 2, sx: 8, sy: 4, sz: 8 }).add('cylinder', '#aeb4c6', { x, y: 12, z: z * 1.06, rx: Math.PI / 2, sx: 3.6, sy: 5, sz: 3.6 });
    for (const [z, rx] of [[-15, -0.2], [15, 0.2]] as const) k.m.box(0, 15, z, 58, 26, 4, '#8f9fc4', { rx }); for (const [x, rz] of [[-28, 0.2], [28, -0.2]] as const) k.m.box(x, 15, 0, 4, 26, 32, '#8f9fc4', { rz }); k.m.box(0, 14, 0, 54, 5, 28, '#626f9c').box(0, 38, 18, 66, 4, 4, '#c9d2ea').box(0, 38, -18, 66, 4, 4, '#c9d2ea').box(-32, 38, 0, 4, 4, 38, '#c9d2ea').box(32, 38, 0, 4, 4, 38, '#c9d2ea').box(0, 34, 0, 54, 5, 30, '#5a5480');
    for (const [x, z, h, c, rz] of [[-18, 2, 15, '#7df3ff', 0.3], [-5, -5, 21, '#c9a4ff', -0.1], [9, 4, 17, '#7df3ff', -0.3], [20, -3, 13, '#c9a4ff', -0.5], [-10, 8, 11, '#c9a4ff', 0.4], [3, 9, 12, '#7df3ff', 0.1]] as const) k.g.add('octahedron', c, { x, y: 40 + h * 0.34, z, rz, sx: h * 0.36, sy: h, sz: h * 0.36, jitter: 0.1 }); k.put(pickModel(), 36, 2, 19, 21, [-0.2, 0.5, 0.25]); k.pool(0, 4, 76, '#4f6fc0');
  },
  flag(k) { around(6, 11, (x, z, a, i) => k.m.add('ico0', i % 2 ? P.rock : mix(P.rock, '#ffffff', 0.2), { x, y: 4, z, sx: 7.4, sy: 6, sz: 7, ry: a, jitter: 0.08 })); k.m.add('ico0', P.rock, { y: 8, s: 8 }).box(0, 6, 0, 4.4, 112, 4.4, WOOD).add('ico1', GOLD, { y: 121, s: 5.4 }); for (const [x, c] of [[-10, '#ff9d8a'], [9, '#fff1b8']] as const) { k.m.add('cone4', GRASS, { x, y: 7, z: 14, s: 3.6, sy: 10 }); bloom(k, x, 14, 14, c, 4.2); } },
  cloud(k) {
    k.m.add('cylinder', PALE, { y: 3, sx: 32, sy: 6, sz: 32 }).add('cylinder', CREAM, { y: 8, sx: 25, sy: 4, sz: 25 }).add('cylinder', DARK, { y: 11, sx: 17, sy: 3, sz: 17 }); k.g.add('cylinder', '#7df3ff', { y: 12.4, sx: 13, sy: 1.6, sz: 13, jitter: 0 }); around(3, 28, (x, z) => k.m.box(x, 5, z, 7, 9, 7, GOLD));
    // The way up, and what goes along it.
    const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, r = 12, t = 16; k.c.quad([Math.sin(a) * r, 13, Math.cos(a) * r], [Math.sin(b) * r, 13, Math.cos(b) * r], [Math.sin(b) * t, 66, Math.cos(b) * t], [Math.sin(a) * t, 66, Math.cos(a) * t], '#a9ecff', 0.02); } for (const [x, y, z, s] of [[-3, 22, 4, 4], [4, 34, 2, 3.4], [-2, 45, 5, 3]] as const) k.g.add('octahedron', GOLD, { x, y, z, sx: s, sy: s, sz: s * 0.5, jitter: 0.05 }); k.pool(0, 4, 84, '#3f9fc8');
  },
  goo(k) {
    // It still wants to get out.
    k.m.add('cylinder', DARK, { y: 5, sx: 32, sy: 10, sz: 32 }).add('cylinder', LID, { y: 11, sx: 29, sy: 4, sz: 29 }); around(3, 31, (x, z, a) => k.m.box(x, 0, z, 9, 14, 7, GOLD, { ry: a }), 0.5); k.put(gooModel(0), 0, 4, 0, 20.5); k.put(gooEyes(0), 0, 4, 0, 20.5);
    const r = 27, n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; k.c.quad([Math.sin(a) * r, 12, Math.cos(a) * r], [Math.sin(b) * r, 12, Math.cos(b) * r], [Math.sin(b) * r, 62, Math.cos(b) * r], [Math.sin(a) * r, 62, Math.cos(a) * r], '#dff4ff', 0.02); }
    k.m.add('cylinder', LID, { y: 64, sx: 30, sy: 5, sz: 30 }).add('cylinder', DARK, { y: 69, sx: 23, sy: 6, sz: 23 }).add('torus', GOLD, { y: 74, s: 9 }).box(0, 1.4, 31, 22, 8, 2, CREAM); for (let i = -2; i <= 2; i++) k.m.box(i * 4.4, 2, 32.2, 2.2, 6.6, 1, i % 2 ? P.ink : GOLD, { rz: -0.4, jitter: 0 }); k.g.add('ico0', '#e2f59a', { x: -12, y: 53, z: 14, s: 4, jitter: 0 }).add('ico0', '#e2f59a', { x: 10, y: 57, z: 12, s: 2.6, jitter: 0 }); k.pool(0, 6, 88, '#7fa82e');
  },
  padlock(k) {
    // Without its legs it is only a padlock. Open, as it should be.
    const RED = '#e85a68', DEEP = '#b0395a', INK = P.ink; k.m.box(0, 0, 0, 72, 5, 52, PALE).box(0, 5, 0, 62, 4, 42, CREAM).box(0, 9, 0, 54, 42, 27, RED).box(0, 12, 0, 48, 36, 31, RED).box(0, 9, 0, 57, 6, 30, DEEP).box(0, 46, 0, 57, 6, 30, DEEP); for (const x of [-24, 24]) for (const y of [12, 49]) k.m.add('ico0', GOLD, { x, y, z: 15.6, s: 3, jitter: 0 });
    k.m.add('cylinder', GOLD, { y: 29, z: 15.6, rx: Math.PI / 2, sx: 11, sy: 3.4, sz: 11 }).add('cylinder', INK, { y: 32, z: 17.2, rx: Math.PI / 2, sx: 4, sy: 2.6, sz: 4, jitter: 0 }).box(0, 21, 17.4, 4.6, 10, 2, INK, { jitter: 0 }); k.put(shackleModel(), 13, 54, 0, 30, [0, 0.75, 0]);
    // The key, which nobody paid for.
    const key = (x: number, y: number) => ({ x: 27 + x, y: 14 + y, z: 26 - y * 0.16 }); k.m.add('torus', GOLD, { ...key(0, 21), rx: 0.15, s: 7.4, sz: 12 }).box(27, 9, 25.6, 4, 21, 4, GOLD, { rx: -0.16 }).box(31.6, 11, 26, 7, 3.4, 3.4, AMBER).box(31, 17, 25, 5.6, 3.4, 3.4, AMBER); k.pool(0, 8, 82, '#c0505a');
  },
  shard(k) {
    // Its screen, half buried where it fell. It will not start again.
    const A = '#dccfae', B = '#c4b594', D = '#a39474', s = 31, r = [-0.3, 0.22, 0.14] as const; k.m.add('cylinder', '#a8776a', { y: 1.6, sx: 36, sy: 3.2, sz: 33 }); around(9, 32, (x, z, a, i) => k.m.add('ico0', i % 2 ? '#a8776a' : '#8f6358', { x, y: 3, z: z * 0.92, sx: 9, sy: 6 + (i % 3) * 2, sz: 8, ry: a, jitter: 0.1 }));
    const part = (x: number, y: number, z: number, w: number, h: number, d: number, tint: string) => { const g = new THREE.BoxGeometry(w, h, d); const m = new THREE.Matrix4().compose(new THREE.Vector3(0, 32, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(1, 1, 1)); g.translate(x, y, z).applyMatrix4(m); k.m.add(g, tint); };
    part(0, 0, 0, 57, 40, 26, A); part(0, 1, -17, 43, 30, 12, B); part(0, 1, -25, 30, 19, 8, D); part(0, 2, 13, 48, 31, 2, D); part(21, -17, 13.6, 4, 2.6, 2, '#7ef0b0'); part(-23, 25, 12, 11, 11, 1, '#ffe06a');
    const face = new THREE.Vector3(0, 2, 14.4).applyEuler(new THREE.Euler(...r, 'YXZ')); k.shine(monolithFace('low'), face.x, 32 + face.y, face.z, s, r); for (const [x, c, ry] of [[31, '#ff7a6a', 0.4], [-31, '#5fc8f0', -0.5]] as const) k.m.add('torus', c, { x, y: 8, z: -6, ry: Math.PI / 2 + ry, s: 13 }); k.m.add('cylinder', '#8b93ad', { x: 20, y: 58, z: -10, rz: -0.8, sx: 1.6, sy: 28, sz: 1.6 }).add('ico0', '#ff6a5a', { x: 30, y: 68, z: -10, s: 4 });
    for (const [x, z, c] of [[-30, 20, '#ff9d8a'], [26, 24, '#fff1b8'], [-6, 31, '#c7a8f2']] as const) { k.m.add('cone4', GRASS, { x, y: 8, z, s: 4, sy: 12 }).add('cone4', LEAF, { x: x + 5, y: 7, z: z - 1, s: 3.4, sy: 10 }); bloom(k, x, 16, z, c, 4.4); } k.pool(0, 20, 84, '#3f5fd0');
  },
  trophy(k) {
    // Full of what was at stake. Somebody has put a flower in it all the same.
    k.m.box(0, 0, 0, 34, 5, 34, PALE).box(0, 5, 0, 27, 15, 27, CASE).box(0, 20, 0, 31, 4, 31, LID).box(0, 8, 13.8, 16, 8, 1.4, GOLD); k.m.add('octahedron', '#7df3ff', { y: 12, z: 15, sx: 3, sy: 3, sz: 1.4, jitter: 0 });
    k.m.add('cylinder', AMBER, { y: 26, sx: 9, sy: 4, sz: 9 }).add('cylinder', GOLD, { y: 33, sx: 3.4, sy: 12, sz: 3.4 }).add('ico0', AMBER, { y: 36, s: 5, jitter: 0 });
    const cup = [[3, 40], [11, 45], [15, 54], [16, 67]] as const, n = 10; for (let j = 0; j < cup.length - 1; j++) for (let i = 0; i < n; i++) { const [r, y] = cup[j]!, [s, z] = cup[j + 1]!, a = (i / n) * TAU, b = ((i + 1) / n) * TAU; k.m.quad([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(b) * r, y, Math.cos(b) * r], [Math.sin(b) * s, z, Math.cos(b) * s], [Math.sin(a) * s, z, Math.cos(a) * s], GOLD, 0.05); }
    disc(k, 0, 63, 0, 15.4, AMBER); around(n, 16, (x, z, a) => k.m.box(x, 65, z, 11, 4, 3, '#ffe08a', { ry: a })); for (const s of [-1, 1]) k.m.add('torus', AMBER, { x: s * 18, y: 56, s: 9, sz: 10 });
    for (const [x, y, z, r] of [[-6, 67, 4, 0.4], [6, 68, 3, -0.5], [0, 71, -4, 0.2], [-1, 69, 8, 1.1]] as const) k.g.add('octahedron', '#ffd95c', { x, y, z, rx: r, rz: r, sx: 6, sy: 6, sz: 3, jitter: 0.05 });
    k.m.add('cone4', GRASS, { x: 9, y: 74, z: -4, s: 2.4, sy: 14 }); bloom(k, 10, 83, -4, PINK, 4.6); k.pool(0, 6, 78, '#c98a2e');
  },
  armstand(k) {
    // What one is good at, for everybody who comes by: two weapons with their marks, and a target that has seen it all.
    k.m.box(0, 0, 0, 74, 5, 32, PALE).box(0, 5, 0, 66, 4, 25, CASE); for (const s of [-1, 1]) k.m.box(s * 27, 9, -3, 6, 62, 6, WOOD).box(s * 27, 71, -3, 8, 4, 8, GOLD); k.m.box(0, 12, -4, 52, 52, 3, PLANK).box(0, 62, -3, 60, 6, 7, WOOD);
    for (const [r, c, z] of [[19, CREAM, -1.6], [14, CORAL, -0.8], [9, CREAM, 0], [4.4, GOLD, 0.8]] as const) k.m.add('cylinder', c, { y: 38, z, rx: Math.PI / 2, sx: r, sy: 2.4, sz: r, jitter: 0.02 });
    k.put(weaponModel('rifle', 'stock', false, 3), -18, 24, 7, 21, [-0.62, Math.PI / 2, 0]); k.put(weaponModel('katana', 'stock', false, 3), 20, 23, 11, 21, [-0.62, -Math.PI / 2, 0]);
    k.m.box(0, 9, 11, 22, 6, 2, GOLD); for (const [x, c] of [[-31, '#ff9d8a'], [31, '#c7a8f2']] as const) { k.m.add('cone4', GRASS, { x, y: 9, z: 9, s: 3.4, sy: 9 }); bloom(k, x, 16, 9, c, 4.4); } k.pool(0, 6, 78, '#c98a2e');
  },

  /* ---------- For helping the city ---------- */
  minirocket(k) { small(k, 'rocket'); },
  miniworm(k) { small(k, 'worm'); },
  miniclock(k) { small(k, 'clock'); },
};
/** Whether it looks like its owner. */
export const isPortrait = (kind: ThingId) => kind === 'statue';

/* ---------- What moves by itself ---------- */
export type GardenMoving = 'seat' | 'flames' | 'ducks' | 'tube' | 'spout' | 'dish' | 'cloth' | 'cloud';
export const GARDEN_MOVING: Partial<Record<ThingId, { what: GardenMoving; y: number; z: number }>> = { swing: { what: 'seat', y: 86, z: 0 }, campfire: { what: 'flames', y: 5, z: 0 }, duckpool: { what: 'ducks', y: 14, z: 0 }, telescope: { what: 'tube', y: 56, z: 0 }, fountain: { what: 'spout', y: 64, z: 0 }, dish: { what: 'dish', y: 78, z: 0 }, flag: { what: 'cloth', y: 115, z: 0 }, cloud: { what: 'cloud', y: 76, z: 0 } };
export const GARDEN_SHAPES: Record<GardenMoving, () => Piece> = {
  seat: () => { const k = new Kit(); for (const x of [-20, 20]) for (const z of [-5, 5]) bar(k, [x, 0, 0], [x, -62, z], 1.8, CREAM); k.m.box(0, -65, 0, 48, 4, 17, PLANK).box(0, -60, -8, 48, 9, 3, PLANK).box(0, -47, -7, 48, 6, 3, WOOD); return k.build(); },
  flames: () => { const k = new Kit(); for (const [x, z, h, r, c] of [[0, -2, 34, 9, '#ff8a3d'], [-7, 2, 22, 6.6, '#ff7a3d'], [7, 3, 25, 6.6, '#ff9a45'], [1, 5, 20, 5.4, '#ffd24a'], [-2, 7, 12, 3.6, '#fff1b8']] as const) k.g.add('cone6', c, { x, y: h / 2, z, sx: r, sy: h, sz: r, ry: x, rz: x * 0.02, jitter: 0.05 }); return k.build(); },
  ducks: () => { const k = new Kit(); duck(k, 0, 28, 0.95, Math.PI / 2); duck(k, 25, -13, 0.78, Math.PI * 1.16); duck(k, -24, -15, 0.7, -0.16); k.m.box(9.4, 17.4, 24.8, 4, 3.4, 10, P.ink, { jitter: 0 }); return k.build(); },
  tube: () => { const k = new Kit(), rx = 0.95, at = (d: number) => ({ y: Math.cos(rx) * d, z: Math.sin(rx) * d, rx }); k.m.add(new THREE.CylinderGeometry(9.5, 8, 46, 8), CREAM, at(12)).add('cylinder', GOLD, { ...at(36), sx: 11.4, sy: 6, sz: 11.4 }).add('cylinder', '#2f3569', { ...at(39.4), sx: 9, sy: 1, sz: 9, jitter: 0 }).add('cylinder', CORAL, { ...at(2), sx: 9.6, sy: 6, sz: 9.6 }).add('cylinder', GOLD, { ...at(-14), sx: 6, sy: 8, sz: 6 }).add('cylinder', P.ink, { ...at(-21), sx: 4.4, sy: 7, sz: 4.4 }).add('cylinder', GOLD, { x: 9, y: 14, z: 8, rx, sx: 2.6, sy: 20, sz: 2.6 }); return k.build(); },
  spout: () => { const k = new Kit(); k.m.add('cone6', '#e4f8ff', { y: 11, sx: 4, sy: 24, sz: 4, jitter: 0.02 }).add('ico0', '#ffffff', { y: 24, s: 5 }); around(6, 1, (x, z, a) => { for (const [r, y, s] of [[6, 24, 3.6], [12, 20, 3.2], [17, 11, 3], [20, 1, 2.6]] as const) k.m.add('ico0', y > 15 ? '#ffffff' : '#bfeaff', { x: x * r, y, z: z * r, s, ry: a }); }); return k.build(); },
  dish: () => {
    const k = new Kit(), R = 54, bowl = [[0, 0], [16, 2], [32, 9], [45, 19], [R, 30]] as const, points = bowl.map(([r, y]) => new THREE.Vector2(r, y)), inside = new THREE.LatheGeometry(points.toReversed(), 14), outside = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p.x, p.y - 2.6)), 14), rx = 0.82, o = { y: 6, z: 2, rx }; k.m.add(inside, '#fbf7ff', { ...o, jitter: 0.03 }).add(outside, '#c9c2ea', { ...o, jitter: 0.03 });
    const at = (x: number, y: number, z: number) => [x, 6 + y * Math.cos(rx) - z * Math.sin(rx), 2 + y * Math.sin(rx) + z * Math.cos(rx)] as const; around(12, R, (x, z, _, i) => { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU; bar(k, at(Math.sin(a) * R, 29, Math.cos(a) * R), at(Math.sin(b) * R, 29, Math.cos(b) * R), 3.4, CORAL); }); around(3, 40, (x, z) => bar(k, at(x, 16, z), at(0, 50, 0), 2.4, PIPE), 0.3); const [, y, z] = at(0, 51, 0); k.m.add('cylinder', GOLD, { y, z, rx, sx: 6, sy: 9, sz: 6 }); k.g.add('ico0', '#ff6a5a', { y: y + 5, z: z + 5, s: 3.6, jitter: 0 }); k.m.box(0, -8, -8, 22, 20, 16, LID); return k.build();
  },
  cloth: () => { const k = new Kit(), fold = (i: number) => Math.sin(i * 1.5) * 4, n = 4, x = (i: number) => 2 + i * 13; for (let i = 0; i < n; i++) { const c = ['#ff7f6b', '#f26d5f', '#4f8df0', '#3f78dc'][i]!, a = [x(i), 0, fold(i)] as const, b = [x(i + 1), 0, fold(i + 1)] as const, d = [x(i + 1) - (i === n - 1 ? 9 : 0), -17, fold(i + 1)] as const, e = [x(i), -34, fold(i)] as const, f = [x(i + 1), -34, fold(i + 1)] as const, g = [x(i), -17, fold(i)] as const; k.m.quad(g, d, b, a, c, 0.01).quad(e, f, d, g, c, 0.01).quad(a, b, d, g, c, 0.01).quad(g, d, f, e, c, 0.01); } k.m.add('torus', '#fff1b8', { x: 24, y: -17, z: 5.6, s: 7, sz: 6 }).add('torus', '#fff1b8', { x: 24, y: -17, z: -1, s: 7, sz: 6 }); return k.build(); },
  cloud: () => { const k = new Kit(); for (const [x, y, z, s, c] of [[0, 4, 0, 17, '#ffffff'], [-17, 0, 2, 13, '#f3f1ff'], [17, 1, 1, 14, '#f3f1ff'], [-7, 11, -3, 12, '#ffffff'], [9, 12, -2, 11, '#ffffff'], [0, -2, 9, 12, '#e4e8fb'], [-27, -3, 0, 8, '#e4e8fb'], [28, -3, 0, 8, '#e4e8fb']] as const) k.m.add(s > 12 ? 'ico1' : 'ico0', c, { x, y, z, sx: s, sy: s * 0.82, sz: s * 0.86, ry: x, jitter: 0.03 }); for (const x of [-6, 6]) k.m.add('ico0', P.ink, { x, y: 1, z: 18.6, sx: 1.8, sy: 3, sz: 1.2, jitter: 0 }); return k.build(); },
};
/** How each one is at a moment, over where it stands: what it has risen, how it has turned and how much it has stretched. */
export function gardenPose(what: GardenMoving, t: number, seed: number): { y?: number; rx?: number; ry?: number; tall?: number } {
  const own = seed * 1.7; switch (what) {
    case 'seat': return { rx: Math.sin(t * 1.5 + own) * 0.24 }; case 'flames': return { ry: Math.sin(t * 2.1 + own) * 0.5, tall: 1 + Math.sin(t * 7 + own) * 0.1 + Math.sin(t * 11.3 + own) * 0.08 };
    case 'ducks': return { y: Math.sin(t * 1.9 + own) * 0.9, ry: t * 0.32 + own }; case 'tube': return { ry: Math.sin(t * 0.16 + own) * 1.1 }; case 'spout': return { ry: t * 0.9, tall: 1 + Math.sin(t * 3.2 + own) * 0.1 };
    case 'dish': return { ry: Math.sin(t * 0.11 + own) * 1.5 }; case 'cloth': return { ry: Math.sin(t * 1.3 + own) * 0.3 + Math.sin(t * 3.1 + own) * 0.07 }; case 'cloud': return { y: Math.sin(t * 1.1 + own) * 3.4, ry: Math.sin(t * 0.5 + own) * 0.16 };
  }
}

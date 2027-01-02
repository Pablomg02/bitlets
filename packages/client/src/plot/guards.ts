/** The shape of what defends a plot, and of what the house gives to whoever holds out. As in things.ts: on the ground, with the middle at the origin and looking towards the street. */
import * as THREE from 'three';
import type { ThingId } from '@bitlets/shared';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, type Piece } from './kit.ts';

const DARK = '#4d4778', CASE = '#5d5590', LID = '#8f86c4', GOLD = '#ffcf4a', AMBER = '#e2a92e', CREAM = P.trim, PALE = '#d9cdee', STEEL = '#e6dff5', CORAL = '#ef8b70', SOOT = '#3a3463', WOOD = '#c98c66', STRAW = '#ffdd7a', CYAN = '#7df3ff', TAU = Math.PI * 2;
/** Smoke and pieces on the ground, where one of them was. */
function rubble(k: Kit, r: number) { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + i, d = r * (0.3 + 0.7 * k.rng.next()), s = 3 + k.rng.next() * 4.5; k.m.add('ico0', i % 3 ? SOOT : '#6b6596', { x: Math.cos(a) * d, y: s * 0.6, z: Math.sin(a) * d, s, ry: i, rx: i * 0.7, jitter: 0.08 }); } for (const [x, z, s] of [[-4, -3, 9], [6, 3, 7], [0, 5, 6]] as const) k.m.add('ico0', '#8d86a6', { x: x * (r / 15), y: 14 + s, z: z * (r / 15), s, ry: x, jitter: 0.06 }); }

/** Off is broken. */
export const GUARDS: Partial<Record<ThingId, (k: Kit, on: boolean) => void>> = {
  turret(k, on) {
    k.m.box(0, 0, 0, 34, 5, 34, PALE).box(0, 5, 0, 26, 9, 26, on ? CASE : SOOT); if (!on) { rubble(k, 15); return; }
    k.m.add('cylinder', DARK, { y: 20, sx: 8, sy: 14, sz: 8 }).add('cylinder', GOLD, { y: 27, sx: 10, sy: 3, sz: 10 }); k.led(0, 8, 13.4, 14, 3, CYAN, false); k.pool(0, 4, 46, '#2f86a8');
  },
  mortar(k, on) {
    k.m.box(0, 0, 0, 72, 6, 72, PALE).add('cylinder', on ? CASE : SOOT, { y: 11, sx: 30, sy: 11, sz: 30 }); if (!on) { rubble(k, 30); return; }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.m.add('box', i % 2 ? WOOD : '#eec19a', { x: Math.cos(a) * 31, y: 13, z: Math.sin(a) * 31, ry: -a, sx: 9, sy: 15, sz: 22 }); } k.m.add('cylinder', GOLD, { y: 17, sx: 25, sy: 2.6, sz: 25 }); k.led(0, 9, 36.6, 20, 4, '#ffcf5a', false); k.pool(0, 6, 76, '#a8702a');
  },
  captcha(k, on) { k.m.box(0, 0, 0, 34, 5, 34, PALE).box(0, 5, 0, 7, 24, 7, on ? LID : SOOT); if (!on) { rubble(k, 15); return; } k.m.box(0, 27, 0, 14, 4, 14, GOLD); k.pool(0, 2, 90, '#6a4ac0'); },
  scarecrow(k) {
    k.m.box(0, 0, 0, 5, 74, 5, WOOD).box(0, 44, 0, 52, 4.4, 4.4, WOOD).box(0, 27, 1, 21, 24, 13, CORAL).box(0, 27, 7.8, 5, 24, 1, CREAM); for (const x of [-27, 27]) k.m.add('cone4', STRAW, { x, y: 45, rz: x > 0 ? -Math.PI / 2 : Math.PI / 2, sx: 5, sy: 11, sz: 5 }); k.m.add('cone6', STRAW, { y: 22, sx: 13, sy: 12, sz: 10 });
    // Its head is an old screen: it looks like a server, and that is what fools them.
    k.m.box(0, 55, 0, 28, 22, 18, '#dccfae').add('cone6', WOOD, { y: 88, sx: 15, sy: 18, sz: 15 }).add('cylinder', WOOD, { y: 79, sx: 23, sy: 2.6, sz: 21 }); k.led(0, 58, 9.3, 21, 15, '#17233f', false); for (const x of [-5, 5]) k.led(x, 65, 9.6, 3.4, 4, '#7dffb8', false); k.led(0, 61, 9.6, 9, 2, '#7dffb8', false);
  },
  siren(k) {
    k.m.box(0, 0, 0, 28, 5, 28, PALE).add('cylinder', STEEL, { y: 34, sx: 4, sy: 58, sz: 4 }).add('cylinder', CORAL, { y: 30, sx: 4.6, sy: 8, sz: 4.6 }).add('cylinder', CORAL, { y: 52, sx: 4.6, sy: 8, sz: 4.6 }).add('cylinder', DARK, { y: 65, sx: 12, sy: 5, sz: 12 });
    k.g.add('ico1', '#ff5a5a', { y: 75, sx: 9.6, sy: 10.5, sz: 9.6, jitter: 0.04 }); k.c.add('ico1', '#ffd0c8', { y: 75, s: 13, jitter: 0.02 }); for (const s of [-1, 1]) k.m.add('cone6', GOLD, { x: s * 17, y: 56, rz: s * Math.PI * 0.5, sx: 9, sy: 17, sz: 9 }); k.pool(0, 4, 84, '#b83a34');
  },
  cannon(k) {
    for (const x of [-13, 13]) { k.m.add('torus', WOOD, { x, y: 17, z: 2, ry: Math.PI / 2, s: 14 }).add('cylinder', GOLD, { x, y: 17, z: 2, rz: Math.PI / 2, sx: 4, sy: 6, sz: 4 }); for (let i = 0; i < 4; i++) k.m.add('box', WOOD, { x, y: 17, z: 2, rx: (i * Math.PI) / 4, sx: 2.6, sy: 27, sz: 2.6 }); } k.m.box(0, 12, -7, 19, 7, 26, '#a8776a');
    k.m.add('cylinder', SOOT, { y: 25, z: 5, rx: Math.PI / 2 - 0.25, sx: 8.6, sy: 41, sz: 8.6 }).add('cylinder', AMBER, { y: 29.6, z: 23.6, rx: Math.PI / 2 - 0.25, sx: 10.4, sy: 5, sz: 10.4 }).add('ico0', AMBER, { y: 19, z: -17, s: 5 }); for (const [x, y, z] of [[27, 5, -6], [32, 5, 4], [29.5, 13, -1]] as const) k.m.add('ico1', SOOT, { x, y, z, s: 5.4 }); k.m.add('ico0', '#ff9db0', { y: 32, z: 29, s: 5 }).add('ico0', '#fff1b8', { x: 4, y: 35, z: 28, s: 3.4 });
  },
  golem(k) {
    k.m.box(0, 0, 0, 72, 6, 60, PALE); for (const x of [-15, 15]) k.m.box(x, 6, 0, 20, 21, 24, CASE).box(x, 6, 5, 23, 8, 30, DARK); k.m.box(0, 27, 0, 54, 42, 34, LID).box(0, 69, -2, 60, 7, 36, CASE).box(0, 76, 2, 27, 21, 22, STEEL).box(0, 97, 2, 31, 5, 25, GOLD);
    for (const s of [-1, 1]) { k.m.box(s * 37, 31, 0, 17, 41, 21, CASE).box(s * 37, 20, 4, 21, 17, 25, DARK); k.led(s * 6.4, 85, 13.4, 5.4, 5.4, CYAN, false); } k.led(0, 43, 17.4, 23, 17, '#17233f', false); k.led(0, 48, 17.8, 13, 7, '#7ef0b0'); k.pool(0, 20, 110, '#3f8ac0');
  },
};

/** The part of each one that turns, on top of what stays still. It looks towards the street too. */
export type GuardMoving = 'barrel' | 'pot' | 'puzzle';
export const GUARDS_MOVING: Partial<Record<ThingId, { what: GuardMoving; y: number; z: number }>> = { turret: { what: 'barrel', y: 36, z: 0 }, mortar: { what: 'pot', y: 24, z: 0 }, captcha: { what: 'puzzle', y: 48, z: 0 } };
export const GUARD_SHAPES: Record<GuardMoving, () => Piece> = {
  barrel: () => { const k = new Kit(); k.m.box(0, -7, -2, 23, 17, 25, STEEL).box(0, 10, -3, 15, 4, 17, GOLD); for (const x of [-5, 5]) k.m.add('cylinder', DARK, { x, y: 1, z: 19, rx: Math.PI / 2, sx: 3.1, sy: 22, sz: 3.1 }).add('cylinder', CORAL, { x, y: 1, z: 29, rx: Math.PI / 2, sx: 4.2, sy: 4, sz: 4.2 }); for (const x of [-6, 6]) k.led(x, 4.4, 10.8, 4, 3.4, CYAN, false); return k.build(); },
  pot: () => { const k = new Kit(), rx = 0.62; k.m.add(new THREE.CylinderGeometry(16, 12, 40, 10), DARK, { y: 15, z: 8, rx }).add('cylinder', CORAL, { y: 31, z: 19, rx, sx: 18, sy: 6, sz: 18 }).add('cylinder', P.ink, { y: 34, z: 21, rx, sx: 12, sy: 1, sz: 12, jitter: 0 }); for (const x of [-18, 18]) k.m.box(x, -8, 0, 6, 26, 16, GOLD); return k.build(); },
  puzzle: () => {
    // Nine small pictures, and one has to be told apart.
    const k = new Kit(), tints = ['#9fdcac', '#a9ecff', '#9fdcac', '#ffb3a6', '#9fdcac', '#a9ecff', '#a9ecff', '#ffb3a6', '#9fdcac']; k.m.box(0, -17, 0, 37, 39, 7, CREAM).box(0, 15, 0, 37, 7, 8, '#4f8fd6');
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const x = ((i % 3) - 1) * 10.6, y = -10 + Math.floor(i / 3) * 9.4; k.g.quad([x - s * 4.4, y - 4, s * 4], [x + s * 4.4, y - 4, s * 4], [x + s * 4.4, y + 4, s * 4], [x - s * 4.4, y + 4, s * 4], tints[i]!, 0); } return k.build();
  },
};

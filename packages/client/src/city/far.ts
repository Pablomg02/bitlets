/** The same things as in a plot, with a tenth of the triangles: from afar nobody sees the rest. They have the same colours and sizes, so that it does not show when one takes the place of the other. */
import { HOUSES, METRE, PLOT, type Paint, type ThingId } from '@bitlets/shared';
import { mix } from '../render/geometry.ts';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, LEDS, type Piece } from '../plot/kit.ts';
import { FLOOR, HALF, SLAB, WALL, floorsOf, rooms } from '../plot/layout.ts';
import { ROOFS, WALLS } from '../plot/paint.ts';
import { build } from '../plot/things.ts';

type V = readonly [number, number, number];
const GOLD = '#ffcf4a', CASE = '#5d5590', SLOT = '#352e60', LAMP = '#5a5288';
/** What one sees of a box from the street: its front, its top and its sides. */
function block(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, tint: string, sides = true, jitter = 0.03) {
  const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, u = y + h, m = k.m; m.quad([a, y, e], [b, y, e], [b, u, e], [a, u, e], tint, jitter).quad([a, u, e], [b, u, e], [b, u, c], [a, u, c], tint, jitter); if (sides) m.quad([b, y, e], [b, y, c], [b, u, c], [b, u, e], tint, jitter).quad([a, y, c], [a, y, e], [a, u, e], [a, u, c], tint, jitter); return k;
}
const front = (k: Kit, x: number, y: number, z: number, w: number, h: number, tint: string) => { k.m.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], tint, 0.02); return k; };
const ground = (k: Kit, x0: number, z0: number, x1: number, z1: number, y: number, tint: string, jitter = 0.02) => { k.m.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], tint, jitter); return k; };

export function floor(level: number, f: number, paint: Paint): Piece {
  const k = new Kit(f + 1), r = rooms(level), { slots, loft } = HOUSES[level]!, top = loft && f === slots.length, cold = f > 0 && !top, y = f * FLOOR, { w, d } = r, own = WALLS[paint.walls], room = cold ? mix(own, '#4a63c0', 0.2) : own, wall = top ? '#f5dca6' : room, side = top ? '#e9c585' : mix(room, '#4a4f9a', 0.16), post = mix(own, '#ffffff', 0.06), l = r.x - w / 2, t = r.x + w / 2, back = r.z - d / 2, u = y + SLAB, h = y + FLOOR, m = k.m;
  block(k, r.x, y - 1, r.z + 1, w + 12, SLAB + 1, d + 10, f ? post : P.trim).m.quad([l + WALL, u + 0.4, r.back], [l + WALL, u + 0.4, r.front], [t - WALL, u + 0.4, r.front], [t - WALL, u + 0.4, r.back], cold ? '#706a9b' : '#efdcc9', 0);
  // In several strips, so that the light of the lamp has where to fade.
  const n = 4, step = (w - WALL * 2) / n; for (let i = 0; i < n; i++) { const a = l + WALL + i * step; m.quad([a, u, r.back], [a + step, u, r.back], [a + step, h, r.back], [a, h, r.back], wall, 0.01); }
  m.quad([l, u, back], [l, u, r.front], [l, h, r.front], [l, h, back], side, 0.01).quad([t, u, r.front], [t, u, back], [t, h, back], [t, h, r.front], side, 0.01).quad([l + WALL, u, r.front], [l + WALL, u, r.back], [l + WALL, h, r.back], [l + WALL, h, r.front], side, 0.01).quad([t - WALL, u, r.back], [t - WALL, u, r.front], [t - WALL, h, r.front], [t - WALL, h, r.back], side, 0.01);
  for (const x of [l + WALL / 2, t - WALL / 2]) front(k, x, u, r.front + 2, WALL + 7, FLOOR - SLAB, post); m.quad([t, u, back], [l, u, back], [l, h, back], [t, h, back], side, 0.01);
  k.g.quad([r.x - w * 0.31, h - 4, r.front - 57], [r.x + w * 0.31, h - 4, r.front - 57], [r.x + w * 0.31, h - 1, r.front - 57], [r.x - w * 0.31, h - 1, r.front - 57], cold ? '#c4f4ff' : '#fff3cf', 0);
  if (top) { const s = r.right - 50; front(k, r.left + 100, u + 10, r.back + 3, 196, 68, '#f6cf7a'); block(k, s, u, r.back + 26, 80, 15, 36, '#79c3bb').m.quad([s - 39, u, r.back + 14], [s + 39, u, r.back + 14], [s + 39, u + 34, r.back + 14], [s - 39, u + 34, r.back + 14], '#5fa9a4', 0); }
  return k.build();
}
export function roof(level: number, color: string, paint: Paint): Piece {
  const tint = ROOFS[paint.roof], k = new Kit(9), { x, z, w, d } = rooms(level), y = floorsOf(level) * FLOOR, t = y + 13, left = x - w / 2, right = x + w / 2; block(k, x, y, z + 1, w + 22, 13, d + 20, tint);
  if (level < 2) block(k, right - 26, t, z - d * 0.2, 18, 29, 18, '#b9566a'); if (level === 1) block(k, left + 30, t, z - 14, 40, 16, 28, '#e6dff5');
  if (level >= 2) { block(k, right - 46, t, z - 20, 6, 24, 6, '#e6dff5', false).m.add('cone4', '#f3eefc', { x: right - 46, y: t + 36, z: z - 16, rx: -2.2, sx: 26, sy: 14, sz: 26 }); for (let i = 0; i < Math.min(3, level - 1); i++) block(k, x - 30 + i * 50 - (level > 3 ? 20 : 0), t, z - 18, 40, 19, 36, '#e6dff5'); }
  if (level >= 1) { const a = left + (level === 1 ? 70 : 34); front(k, a, t, z - 20, 4, 64, '#e6dff5'); front(k, a + 17, t + 42, z - 20, 32, 20, color); } return k.build();
}
/** The tanks, which nobody sees inside of. */
export function tanks(level: number): Piece { const k = new Kit(3), r = rooms(level), from = r.left + 4 + HOUSES[level]!.slots[0]! * 40, n = level < 3 ? 1 : 3, wide = (r.right - from) / n, h = level < 3 ? 32 : 62; for (let i = 0; i < n; i++) { const x = from + (i + 0.5) * wide, w = Math.min(38, wide - 5); block(k, x, SLAB, r.front - 50, w, 6, w, '#7a6aa8'); block(k, x, SLAB + 6, r.front - 50, w - 5, h - 6, w - 5, '#c3cdea'); block(k, x, SLAB + h, r.front - 50, w, 6, w, '#7a6aa8'); } return k.build(); }

/** Three rows of lights instead of thirty of them. */
function server(k: Kit, on: boolean, w: number, h: number, body: string, lid: string, tints: readonly string[]) {
  block(k, 0, 0, 0, w, h, 31, on ? body : '#4a4470'); front(k, 0, 7, 16, w - 7, h - 13, SLOT); block(k, 0, h, 0, w + 3, 4, 34, on ? lid : '#6b6596', false);
  const rows = 4, each = (h - 16) / rows; for (let i = 0; i < rows; i++) { const y = 10 + i * each; if (on) { k.led(-6, y + 2, 16.8, w * 0.4, 3.4, tints[i % tints.length]!); k.led(w * 0.27, y + 2, 16.8, w * 0.17, 3.4, tints[(i + 1) % tints.length]!); } else k.led(w * 0.24, y + 2, 16.8, 7, 2.4, LAMP, false); }
}
const SHAPES: Partial<Record<ThingId, (k: Kit, on: boolean, look: number) => void>> = {
  old(k, on) { block(k, 0, 0, 0, 37, 22, 32, '#d8a57b'); block(k, 0, 22, -2, 31, 30, 24, on ? '#dccfae' : '#a49cb0'); k.led(0, 31, 10.6, 24, 17, on ? '#1d3a4a' : '#241f3d', false); if (on) k.led(0, 35, 11, 14, 3, '#7dffb8', false).led(0, 41, 11, 9, 3, '#7dffb8', false); },
  rack: (k, on) => server(k, on, 34, 64, CASE, '#8f86c4', LEDS), blade(k, on) { server(k, on, 36, 71, '#c9c2ea', '#7a6aa8', ['#7df3ff', LEDS[0]]); if (on) k.led(0, 64, 17, 30, 3, '#7df3ff', false); },
  quantum(k, on) { block(k, 0, 0, 0, 34, 11, 32, on ? '#7a6aa8' : CASE); block(k, 0, 72, 0, 34, 10, 32, on ? '#b49be2' : '#6b6596'); front(k, 0, 11, -8, 28, 61, '#4d4778'); for (const [y, r] of [[64, 26], [53, 22], [43, 18], [33, 14]] as const) front(k, 0, y, 8, r, 5, on ? GOLD : '#8d8468'); if (on) k.led(0, 16, 9, 14, 14, '#7df3ff', false); },
  solar(k) { const tilt = 0.52, c = Math.cos(tilt), s = Math.sin(tilt), at = (x: number, z: number, up: number): V => [x, 27 - z * s + up * c, z * c + up * s], panel = (x0: number, z0: number, x1: number, z1: number, up: number, tint: string) => k.m.quad(at(x0, z1, up), at(x1, z1, up), at(x1, z0, up), at(x0, z0, up), tint, 0.05); block(k, 0, 0, 6, 46, 14, 5, '#8c86ae', false); panel(-37, -30, 37, 30, 0, P.trim); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) panel(-34 + i * 34.5, -27 + j * 27.5, -0.5 + i * 34.5, -0.5 + j * 27.5, 2, (i + j) % 2 ? '#4f8fd6' : '#3f78c4'); },
  windmill(k) { block(k, 0, 0, 0, 46, 14, 46, '#ece2ee'); const [a, b] = [8.5, 4.4], y = 130; k.m.quad([-a, 14, a], [a, 14, a], [b, y, b], [-b, y, b], '#fbf7ff', 0.02).quad([a, 14, a], [a, 14, -a], [b, y, -b], [b, y, b], '#fbf7ff', 0.02).quad([-a, 14, -a], [-a, 14, a], [-b, y, b], [-b, y, -b], '#fbf7ff', 0.02); block(k, 0, 126, -3, 13, 13, 30, '#e6dff5'); },
  path: (k, _, look) => { ground(k, -18.5, -18, 18, 18.5, 2.4, look % 2 ? P.walk : P.plaza2); }, hedge: (k) => { block(k, 0, 0, 0, 38, 34, 38, '#66b986'); },
  flowers(k) { block(k, 0, 0, 0, 74, 9, 32, P.crate2); for (let i = 0; i < 7; i++) k.m.add('octahedron', ['#ff9d8a', '#fff1b8', '#c7a8f2', '#ff8fb0'][i % 4]!, { x: -28 + i * 9.4, y: 19 + (i % 3) * 2, z: i % 2 ? 6 : -4, sx: 7, sy: 9, sz: 7 }); },
  lamp(k) { block(k, 0, 0, 0, 14, 4, 14, '#d9cdee', false); front(k, 0, 4, 0, 5.6, 62, P.dark); k.m.quad([2.8, 4, 0], [2.8, 4, -5], [2.8, 66, -5], [2.8, 66, 0], P.dark, 0).add('cone4', P.dark, { y: 86, sx: 11, sy: 7, sz: 11 }); k.g.add('octahedron', '#fff1b8', { y: 74.5, s: 11, jitter: 0 }); },
  bench(k) { block(k, 0, 15, 2, 70, 4, 16, P.crate, false); front(k, 0, 23, -9, 70, 16, '#eec19a'); for (const x of [-29, 29]) front(k, x, 0, 8, 5, 15, P.metal); },
  parasol(k) { ground(k, -35, -35, 35, 35, 2.4, P.trim); front(k, 0, 2, 0, 5, 62, P.trunk); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2, r = 41; k.m.tri([0, 84, 0], [Math.cos(b) * r, 63, Math.sin(b) * r], [Math.cos(a) * r, 63, Math.sin(a) * r], i % 2 ? P.trim : '#f3a9b8', 0.02); } for (const [x, z] of [[-24, 9], [24, -6], [4, 25]] as const) block(k, x, 2, z, 15, 14, 15, '#ef8b70', false); },
  pond(k) { const n = 12, at = (i: number, r: number, y: number): V => { const a = (i / n) * Math.PI * 2, q = r * (1 + 0.05 * Math.sin(i * 2.3)); return [Math.cos(a) * 72 * q, y, Math.sin(a) * 52 * q]; }; for (let i = 0; i < n; i++) k.m.quad(at(i + 1, 1, 1), at(i, 1, 1), at(i, 0.82, 5), at(i + 1, 0.82, 5), P.shore, 0.03).tri([0, 4, 0], at(i + 1, 0.82, 4.4), at(i, 0.82, 4.4), i % 3 ? P.water : P.shallow, 0.03); block(k, 15, 6, 10, 20, 13, 16, '#ffd34d'); },
  rock(k, _, look) { const s = 0.86 + (look % 3) * 0.16; k.m.add('octahedron', P.rock, { y: 9 * s, sx: 20 * s, sy: 15 * s, sz: 18 * s, ry: look, jitter: 0.09 }); },
  tree: (k, _, look) => leafy(k, [1.02, 0.86, 1.1, 0.94][look % 4]!, look), sapling: (k, _, look) => leafy(k, 0.62, look),
};
/** A tree of the garden, and those of the hill. */
export function leafy(k: Kit, s: number, look: number, x = 0, y = 0, z = 0) { const c = [P.leaves[0], P.leaves[3], P.leaves[2], P.leaves[4], P.leaves[1]][look % 5]!; block(k, x, y, z, 11 * s, 40 * s, 11 * s, P.trunk); k.m.add('ico0', c, { x, y: y + 61 * s, z, sx: 34 * s, sy: 32 * s, sz: 34 * s, ry: look * 1.3, jitter: 0.07 }).add('ico0', mix(c, '#ffffff', 0.12), { x: x + 15 * s, y: y + 78 * s, z: z + 7 * s, s: 19 * s, ry: look, jitter: 0.07 }); return k; }
/** What has no simpler shape is dear and there are few of them: they go as they are. */
export function simple(kind: ThingId, on: boolean, look: number): Piece { const shape = SHAPES[kind]; if (!shape) return build(kind, on, look); const k = new Kit(look + 1); shape(k, on, look); return k.build(); }

/** The ground of a plot: its edge, golden for one's own, the grass and the way in. `cells` is how many of the grid go together. */
export function lawn(own: boolean, cells: 1 | 2): Piece {
  const k = new Kit(13), [low, high] = own ? ['#e2a92e', '#ffcf4a'] : ['#d9c9b4', '#f6ead8'], R = HALF + 12, q = METRE * cells, n = PLOT.cells / cells; block(k, 0, -14, 0, R * 2 + 2, 11, R * 2 + 2, low); for (const [x0, z0, x1, z1] of [[-R, -R, R, -HALF], [-R, HALF, R, R], [-R, -HALF, -HALF, HALF], [HALF, -HALF, R, HALF]] as const) ground(k, x0, z0, x1, z1, -0.6, high, 0.01);
  if (cells === 1) ground(k, -HALF, -HALF, HALF, HALF, -0.5, '#7fc49a', 0); const gap = cells === 1 ? 0.4 : 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -HALF + i * q, z = -HALF + j * q; ground(k, x + gap, z + gap, x + q - gap, z + q - gap, 0, mix((i + j) % 2 ? '#9fdcac' : '#8fd2a6', '#ffffff', k.rng.next() * 0.09), 0.018); }
  for (let j = 0; j < 3; j++) ground(k, -38 + (j % 2) * 2.5, HALF - 38 - j * METRE, 38 - (j % 2) * 2.5, HALF - 2 - j * METRE, 1, j % 2 ? P.plaza2 : P.walk); ground(k, -38, HALF + 1, 38, HALF + 23, 0.2, P.walk); return k.build();
}

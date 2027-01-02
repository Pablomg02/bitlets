/** What cities build together: the whole monument, as it grows, and the small one for the plot of whoever has helped. The middle of each is the origin, and it looks at the street. */
import { BUILDING, type MonumentId } from '@bitlets/shared';
import { boxModel, wormModel } from '../render/models.ts';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, type Piece } from './kit.ts';

const TAU = Math.PI * 2, GOLD = '#ffcf4a', AMBER = '#e2a92e', CREAM = P.trim, STONE = '#efe3ee', SHADE = '#d9cdee', CORAL = '#ef8b70', WOOD = '#c98c66', PLANK = '#eec19a', CRANE = '#ffc23d', CASE = '#5d5590', GLASS = '#7df3ff', WARM = '#ffe48a';
/** How high what it stands on is, and how high each one gets over that. */
export const BASE = 120, TALL = { rocket: 430, worm: 400, clock: 440 } as const satisfies Record<MonumentId, number>;
/** What it takes on the ground, from its middle. */
export const WIDE = 150;
type V = readonly [number, number, number];
/** A ring of faces between two heights, closed on top if it says so. */
function drum(k: Kit, y0: number, y1: number, r0: number, r1: number, tint: string, n = 10, top: string | null = null, other = tint) {
  const at = (i: number, r: number, y: number): V => { const a = ((i + 0.5) / n) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let i = 0; i < n; i++) { const c = i % 2 ? tint : other; if (r1 > 0) k.m.quad(at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1), c, 0.03); else k.m.tri(at(i, r0, y0), at(i + 1, r0, y0), [0, y1, 0], c, 0.03); if (top) k.m.tri([0, y1, 0], at(i, r1, y1), at(i + 1, r1, y1), top, 0.02); }
}

/* ---------- What grows ---------- */
/** Each one over its base, from the ground up. `s` is how many stages there are. */
const SHAPES: Record<MonumentId, (k: Kit, s: number) => void> = {
  rocket(k, s) {
    if (s < 1) return; drum(k, 0, 16, 62, 58, CASE, 10, '#8f86c4'); drum(k, 16, 46, 24, 34, '#7d7aa6', 10);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8, x = Math.sin(a), z = Math.cos(a), at = (r: number, y: number, d: number): V => [x * r + z * d, y, z * r - x * d]; for (const d of [-4, 4]) { const f: V[] = [at(34, 48, d), at(82, 18, d), at(82, 62, d), at(38, 150, d)]; if (d > 0) f.reverse(); k.m.quad(f[0]!, f[1]!, f[2]!, f[3]!, CORAL, 0.03); } k.m.quad(at(82, 18, -4), at(82, 18, 4), at(82, 62, 4), at(82, 62, -4), '#d9745c', 0).quad(at(82, 62, -4), at(82, 62, 4), at(38, 150, 4), at(38, 150, -4), '#f6a58c', 0); }
    if (s < 2) return; drum(k, 46, 66, 40, 48, CORAL); drum(k, 66, 180, 48, 52, CREAM, 10, s < 3 ? '#8f86c4' : null, '#f3eefc');
    if (s < 3) return; drum(k, 180, 194, 53, 53, CORAL, 10); drum(k, 194, 300, 52, 46, CREAM, 10, s < 4 ? '#8f86c4' : null, '#f3eefc'); k.m.add('torus', GOLD, { y: 250, z: 48, s: 22, sz: 26 }); k.g.add('cylinder', s < BUILDING.stages ? '#5f98da' : GLASS, { y: 250, z: 46, rx: Math.PI / 2, sx: 20, sy: 6, sz: 20, jitter: 0 });
    if (s < 4) return; drum(k, 300, 312, 47, 47, GOLD, 10); drum(k, 312, 356, 46, 34, CORAL, 10); drum(k, 356, 392, 34, 14, CORAL, 10, '#d9745c');
    if (s < 5) return; drum(k, 392, 410, 14, 0, '#f6a58c', 10); k.m.add('cylinder', GOLD, { y: 412, sx: 2.6, sy: 26, sz: 2.6 }); k.g.add('ico0', WARM, { y: 424, s: 7, jitter: 0 });
    // What it has won the tokens for, and a bit of smoke: it always looks about to leave.
    k.m.add('cylinder', GOLD, { y: 124, z: 49, rx: Math.PI / 2, sx: 20, sy: 7, sz: 20 }).add('cylinder', '#fff1b8', { y: 124, z: 53, rx: Math.PI / 2, sx: 13, sy: 3, sz: 13 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.m.add('ico0', i % 2 ? '#ffffff' : '#e9eefc', { x: Math.sin(a) * 60, y: 20, z: Math.cos(a) * 60, sx: 25, sy: 17 + (i % 3) * 4, sz: 24, ry: i }); } for (const y of [90, 160, 214]) for (const d of [-26, 26]) k.led(d, y, 50, 7, 7, WARM, false);
  },
  worm(k, s) {
    // It comes out of the ground, looks at the city and goes in again behind.
    const body: V[] = [[-58, 0, 0], [-64, 48, 0], [-56, 98, 4], [-34, 146, 8], [-10, 192, 12], [0, 242, 16]], tail: V[] = [[10, 4, -44], [26, 66, -42], [60, 92, -38], [90, 60, -34], [100, 6, -30]]; if (s < 1) return; for (const [x, z, r] of [[-58, 0, 62], [10, -44, 42], [100, -30, 38]] as const) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.m.add('ico0', i % 2 ? '#a8776a' : '#8f6358', { x: x + Math.sin(a) * r, y: 4, z: z + Math.cos(a) * r, sx: 19, sy: 13 + (i % 3) * 4, sz: 18, ry: i }); }
    const part = (p: V, i: number, size: number) => k.put(wormModel(i % 2 ? 'band' : 'ring'), p[0], p[1] - size * 0.1, p[2], size, [0, 0.2, 0]); body.slice(0, [2, 3, 5, 6, 6][s - 1]).forEach((p, i) => part(p, i, 98 - i * 2)); tail.slice(0, [1, 3, 4, 5, 5][s - 1]).forEach((p, i) => part(p, i, 62 - i * 3));
    if (s < 4) return; k.put(wormModel('head'), 4, 258, 24, 102, [0, 0.12, 0]);
    if (s < 5) return; k.m.add('cylinder', GOLD, { x: 2, y: 384, z: 22, rz: -0.12, sx: 33, sy: 16, sz: 33 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.m.add('cone4', GOLD, { x: 4 + Math.sin(a) * 27, y: 400, z: 22 + Math.cos(a) * 27, rz: -0.12, sx: 9, sy: 24, sz: 9 }); } for (const [x, c] of [[-13, '#ff6a5a'], [2, GLASS], [17, '#7ef0b0']] as const) k.g.add('octahedron', c, { x, y: 385, z: 55, s: 5.5, jitter: 0 });
  },
  clock(k, s) {
    const face = (w: number, y0: number, y1: number, tint: string, edge: string) => { k.m.box(0, y0, 0, w, y1 - y0, w, tint); for (const x of [-1, 1]) for (const z of [-1, 1]) k.m.box(x * (w / 2 - 3), y0, z * (w / 2 - 3), 12, y1 - y0, 12, edge); };
    if (s < 1) return; k.m.box(0, 0, 0, 132, 14, 132, SHADE); face(112, 14, 90, PLANK, AMBER); k.m.box(0, 90, 0, 124, 10, 124, AMBER).box(0, 14, 57, 38, 54, 6, CASE).box(0, 14, 60, 28, 46, 4, WOOD); k.g.quad([-7, 72, 60], [7, 72, 60], [7, 82, 60], [-7, 82, 60], s < 5 ? '#c98c66' : WARM, 0);
    if (s < 2) return; face(92, 100, 190, CREAM, WOOD); for (const y of [112, 150]) k.m.box(0, y, 46, 30, 28, 3, CASE); if (s >= 5) for (const y of [115, 153]) k.led(0, y, 48, 24, 22, WARM, false);
    if (s < 3) return; k.m.box(0, 190, 0, 102, 9, 102, AMBER); face(88, 199, 270, CREAM, WOOD); k.put(boxModel('chest', true), 0, 206, 46, 0.9); k.put(boxModel('lid', true), 0, 226, 31, 0.9, [-0.9, 0, 0]); k.m.box(0, 200, 52, 58, 6, 44, WOOD);
    if (s < 4) return; k.m.box(0, 270, 0, 126, 10, 126, AMBER); face(112, 280, 372, PLANK, AMBER); for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4, x = Math.sin(a), z = Math.cos(a); k.m.add('cylinder', GOLD, { x: x * 57, y: 326, z: z * 57, rx: Math.PI / 2, rz: i % 2 ? Math.PI / 2 : 0, sx: 41, sy: 6, sz: 41 }); }
    for (const [x, z, ry] of [[0, 62, 0], [62, 0, TAU / 4], [-62, 0, -TAU / 4]] as const) { const cos = Math.cos(ry), sin = Math.sin(ry), at = (u: number, v: number, d: number): V => [x + u * cos + d * sin, 326 + v, z - u * sin + d * cos], n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; (s < 5 ? k.m : k.g).tri(at(0, 0, 0), at(Math.cos(a) * 34, Math.sin(a) * 34, 0), at(Math.cos(b) * 34, Math.sin(b) * 34, 0), '#fff6da', 0); } if (s >= 5) for (const [a, l, w] of [[0.9, 19, 3.4], [-0.9, 28, 2.4]] as const) { const c = Math.cos(a), q = Math.sin(a), p = (u: number, v: number) => at(u * c + v * q, v * c - u * q, 2); k.g.quad(p(-w, -5), p(w, -5), p(w, l), p(-w, l), '#2b2350', 0); } }
    if (s < 5) return; k.m.box(0, 372, 0, 128, 8, 128, AMBER).add('cone4', CORAL, { y: 408, ry: TAU / 8, sx: 88, sy: 56, sz: 88 }).add('ico0', GOLD, { y: 438, s: 9 }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.m.add('cone4', GOLD, { x: x * 56, y: 390, z: z * 56, sx: 9, sy: 24, sz: 9 });
  },
};
/** Where the works are at each stage, over the base. */
const WORKS: Record<MonumentId, readonly number[]> = { rocket: [0, 60, 180, 300, 392], worm: [0, 110, 210, 280, 360], clock: [0, 100, 190, 270, 372] };
/** What waits next to it until it is used, as what it is built with: tokens, earth from the burrows or chests. */
const PILES: Record<MonumentId, (k: Kit, x: number, y: number, z: number) => void> = {
  rocket: (k, x, y, z) => { for (let i = 0; i < 7; i++) k.m.add('cylinder', i % 2 ? GOLD : AMBER, { x: x + (i % 3) * 15 - 15, y: y + 5 + Math.floor(i / 3) * 9, z: z + (i % 2) * 9, sx: 13, sy: 8, sz: 13 }); },
  worm: (k, x, y, z) => { for (const [dx, s, h] of [[0, 27, 25], [22, 17, 15], [-20, 15, 12]] as const) k.m.add('ico0', '#a8776a', { x: x + dx, y: y + h * 0.3, z, sx: s, sy: h, sz: s * 0.8, ry: dx }); },
  clock: (k, x, y, z) => { k.put(boxModel('chest', true), x, y, z, 0.7).put(boxModel('chest', false), x + 30, y, z + 4, 0.62).put(boxModel('chest', true), x + 12, y + 16, z, 0.56); },
};

/* ---------- What it stands on ---------- */
function base(k: Kit, stars: number, done: boolean) {
  drum(k, 0, 58, WIDE, 138, STONE, 12, '#fff8ee', SHADE); drum(k, 58, 66, 142, 142, GOLD, 12, '#fff8ee'); drum(k, 66, 112, 122, 114, STONE, 12, '#fff8ee', SHADE); drum(k, 112, BASE, 118, 118, done ? GOLD : SHADE, 12, '#fdeedd');
  for (let i = 0; i < 6; i++) k.m.box(0, 0, 156 - i * 5, 74, 11 * (i + 1), 10, i % 2 ? CREAM : '#f6e6d0'); k.m.box(0, 74, 116, 78, 32, 6, CASE).box(0, 78, 118, 68, 24, 6, done ? GOLD : '#8f86c4');
  // One for each time that the city has finished it.
  for (let i = 0; i < stars; i++) k.g.add('octahedron', '#fffbe0', { x: (i - (stars - 1) / 2) * 15, y: 90, z: 123, sx: 6, sy: 8, sz: 3, jitter: 0 });
  if (!done) return; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (Math.cos(a) < -0.3) continue; k.m.add('cylinder', '#5a5480', { x: Math.sin(a) * 131, y: 74, z: Math.cos(a) * 131, sx: 2.4, sy: 18, sz: 2.4 }); k.g.add('ico0', WARM, { x: Math.sin(a) * 131, y: 87, z: Math.cos(a) * 131, s: 6, jitter: 0 }); }
  for (const s of [-1, 1]) for (const [i, c] of ['#6cbd92', '#8fd3a4'].entries()) k.m.add('ico0', c, { x: s * (62 + i * 22), y: 14, z: 146 - i * 12, sx: 19, sy: 17, sz: 15, ry: i });
}
function works(k: Kit, id: MonumentId, s: number) {
  const top = BASE + WORKS[id][s]!, high = Math.min(BASE + TALL[id] + 30, top + 130), x = 112, m = k.m;
  // Poles with planks up to where they are, and a crane that is always a bit higher.
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * 88, BASE - 6, b * 74, 5, top - BASE + 62, 5, WOOD); for (const y of s ? [top, top - 78].filter((v) => v > BASE + 30) : []) { for (const b of [-1, 1]) m.box(0, y, b * 74, 186, 4, 20, PLANK); for (const a of [-1, 1]) m.box(a * 88, y, 0, 20, 4, 150, PLANK); m.box(0, y + 24, 82, 180, 3, 3, WOOD); }
  m.box(x + 14, 60, -52, 15, high - 60, 15, CRANE).box(x + 14, high, -52, 21, 22, 21, CASE).box(x - 66, high + 22, -52, 250, 9, 10, CRANE).box(x + 50, high + 6, -52, 26, 24, 20, '#7d7aa6').box(x - 130, high - 34, -52, 2, 56, 2, P.ink).box(x - 130, high - 62, -52, 36, 28, 28, id === 'clock' ? WOOD : id === 'worm' ? '#a8776a' : CREAM); for (let y = 90; y < high - 20; y += 40) m.box(x + 14, y, -52, 18, 4, 18, AMBER);
  k.g.add('ico0', '#ff6a5a', { x: x + 14, y: high + 38, z: -52, s: 6, jitter: 0 }); PILES[id](k, -104, 66, 76);
}
/** All of it at a stage. `stars` is how many times the city has finished it, and not more than five fit. */
export function monument(id: MonumentId, stage: number, stars = 0): Piece {
  const k = new Kit(stage + 1), done = stage >= BUILDING.stages, { solid, glow } = shape(id, stage).layers; base(k, Math.min(5, stars), done); if (solid) k.put(solid, 0, BASE, 0); if (glow) k.shine(glow, 0, BASE, 0, 1); if (!done) works(k, id, stage); const p = k.build(); solid?.dispose(); glow?.dispose(); return p;
}
function shape(id: MonumentId, stage: number): Piece { const k = new Kit(3); SHAPES[id](k, stage); return k.build(); }

/** The small one, on a stone with a plaque. */
export function small(k: Kit, id: MonumentId) {
  const { solid, glow } = shape(id, BUILDING.stages).layers, s = id === 'worm' ? 0.19 : 0.2; k.m.box(0, 0, 0, 60, 7, 60, SHADE).box(0, 7, 0, 48, 11, 48, STONE).box(0, 9, 24.4, 24, 7, 1.6, GOLD); k.put(solid!, 0, 18, 0, s); k.shine(glow!, 0, 18, 0, s); k.pool(0, 8, 78, '#c98a2e');
}

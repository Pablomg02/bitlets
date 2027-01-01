/** The house without its front, so that everything inside is in sight, and what its owner has in it: saved tokens and weapons. */
import { ARMOR, HOUSES, METRE, priceOf, type AmmoId, type ArmorId, type Paint, type PatchId, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { mix } from '../render/geometry.ts';
import { ammoModel, armorModel, boxModel, patchModel, tokenModel, weaponModel } from '../render/models.ts';
import { PALETTE as P } from '../render/palette.ts';
import { Kit, type Piece } from './kit.ts';
import { FLOOR, SLAB, WALL, floorAt, floorsOf, pitchOf, rooms, type Box } from './layout.ts';
import { ROOFS, WALLS } from './paint.ts';

const GOLD = '#ffcf4a', TAU = Math.PI * 2;
export interface Gun { id: WeaponId; skin: WeaponSkin }
/** Everything else for a match that is at home: pieces of armour, each consumable, and the classes of bullets. */
export interface Gear { armor: readonly ArmorId[]; patches: readonly PatchId[]; ammo: readonly AmmoId[] }
export const NO_GEAR: Gear = { armor: [], patches: [], ammo: [] };
/** What there is room to show. It says nothing about how much one can keep. */
export const gearOnShow = ({ armor, patches, ammo }: Gear, level: number): Gear => { const { loft } = HOUSES[level]!; return { armor: [...armor].sort((a, b) => ARMOR[b].price - ARMOR[a].price).slice(0, loft ? 4 : 1), patches: patches.slice(0, loft ? 14 : 3), ammo: loft ? ammo : [] }; };
const roomFor = (level: number) => (HOUSES[level]!.loft ? 12 : 2);
/** Those that hang on the wall: the best ones, if not all of them fit. */
export const onShow = (guns: readonly Gun[], level: number) => [...guns].sort((a, b) => (priceOf(b.id) ?? 0) - (priceOf(a.id) ?? 0)).slice(0, roomFor(level));
/** How many tanks the tokens have, and how full each one is. They are never full, and each new token counts less than the one before. */
export function tanks(level: number, tokens: number): number[] { const n = level < 3 ? 1 : 3, whole = Math.min(0.98, Math.log10(1 + Math.max(0, tokens) / 40) / 3.2) * n; return Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0, whole - i))); }

/** One floor, with nothing in it but what is always there. The first one is on the ground. */
export function floor(level: number, f: number, paint: Paint): Piece {
  const k = new Kit(f + 1), r = rooms(level), { slots, loft } = HOUSES[level]!, top = loft && f === slots.length, cold = f > 0 && !top, y = f * FLOOR, w = r.w, d = r.d, back = r.z - d / 2, own = WALLS[paint.walls], /** The rooms of the servers are cooler and darker, but still of its colour. */ room = cold ? mix(own, '#4a63c0', 0.2) : own, wall = top ? '#f5dca6' : room, side = top ? '#e9c585' : mix(room, '#4a4f9a', 0.16), post = mix(own, '#ffffff', 0.06);
  k.m.box(r.x, y, r.z + 1, w + 8, SLAB, d + 8, P.trim, { jitter: 0.015 }); if (f) k.m.box(r.x, y - 3, r.front + 3, w + 14, SLAB + 5, 5, post, { jitter: 0.01 }); const nx = Math.round(w / METRE), nz = Math.round(d / METRE), [a, b] = cold ? ['#6b6596', '#767099'] : ['#e9d3c0', '#f6e5d2'];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.m.box(r.x - w / 2 + (i + 0.5) * METRE, y + SLAB - 0.6, back + (j + 0.5) * METRE, METRE - 1, 1, METRE - 1, (i + j) % 2 ? a! : b!, { jitter: 0.02 });
  k.m.box(r.x, y + SLAB, (back + r.back) / 2, w, FLOOR - SLAB, r.back - back, wall, { jitter: 0.012 }); for (const s of [-1, 1]) k.m.box(r.x + s * (w / 2 - WALL / 2), y + SLAB, r.z, WALL, FLOOR - SLAB, d, side, { jitter: 0.012 }).box(r.x + s * (w / 2 - WALL / 2), y + SLAB, r.front - 1, WALL + 7, FLOOR - SLAB, 6, post, { jitter: 0.01 });
  k.m.box(r.x, y + SLAB, r.back + 1, w - WALL * 2, 5, 2, cold ? '#5d5590' : P.trim, { jitter: 0 });
  // The light of the ceiling, and a mark for each server that fits.
  const n = slots[f] ?? 0, p = n ? pitchOf(level, f) : 0; k.g.box(r.x, y + FLOOR - 4, r.front - 60, w * 0.62, 3, 5, cold ? '#c4f4ff' : '#fff3cf', { jitter: 0 });
  for (let i = 0; i < n; i++) { const x = r.left + (f ? 0 : 2) + (i + 0.5) * p; k.m.box(x, y + SLAB, r.front - 52, 38, 1.4, 38, cold ? '#8f88bd' : '#d9c0ad', { jitter: 0 }).box(x, y + SLAB, r.front - 52, 33, 1.8, 33, cold ? '#5d5790' : '#c9ab97', { jitter: 0 }).box(x, y + 26, r.back + 0.6, 9, 9, 1.4, cold ? '#5d5590' : P.trim, { jitter: 0 }).box(x - 1.8, y + 29, r.back + 1.4, 1.5, 3.4, 1, P.ink, { jitter: 0 }).box(x + 1.8, y + 29, r.back + 1.4, 1.5, 3.4, 1, P.ink, { jitter: 0 }); }
  // Cables that go up from one floor to the next.
  if (cold) for (const [i, c] of ['#ff7a6a', '#5fc8f0', GOLD].entries()) k.m.box(r.x, y + FLOOR - 13 + i * 3, r.back + 2, w - WALL * 2, 2, 2, c, { jitter: 0 });
  if (!f) k.pool(r.x, r.front + 30, w * 0.62, '#b98448'); if (top) loftOf(k, r, y + SLAB);
  return k.build();
}
function loftOf(k: Kit, r: ReturnType<typeof rooms>, y: number) {
  // The board of the armoury, and a corner to rest in.
  const x = r.left + 100; k.m.box(x, y + 13, r.back + 1.5, 190, 64, 3, '#f6cf7a').box(x, y + 10, r.back + 2.5, 198, 4, 6, P.crate2).box(x, y + 76, r.back + 2.5, 198, 4, 6, P.crate2);
  const s = r.right - 50; k.m.box(s, y, r.back + 26, 74, 14, 36, '#79c3bb').box(s, y, r.back + 10, 78, 34, 10, '#5fa9a4').box(s - 36, y, r.back + 26, 9, 24, 38, '#5fa9a4').box(s + 36, y, r.back + 26, 9, 24, 38, '#5fa9a4').box(s - 16, y + 14, r.back + 20, 18, 12, 7, GOLD, { rx: -0.2 });
  k.m.add('cylinder', '#f3a9b8', { x: s - 4, y: y + 1, z: r.front - 30, sx: 44, sy: 2, sz: 26 }).add('cylinder', '#fff1d8', { x: s - 4, y: y + 1.8, z: r.front - 30, sx: 34, sy: 2, sz: 19 }).box(s - 4, y, r.front - 30, 20, 15, 16, P.crate2).box(s - 4, y + 15, r.front - 30, 34, 4, 24, P.crate);
  k.m.box(r.left + 14, y, r.back + 60, 17, 14, 17, '#ee8d79').add('ico1', P.leaves[1], { x: r.left + 14, y: y + 26, z: r.back + 60, s: 13 }).add('ico0', P.leaves[0], { x: r.left + 21, y: y + 36, z: r.back + 63, s: 9 }).add('ico0', P.leaves[4], { x: r.left + 7, y: y + 34, z: r.back + 57, s: 8 });
}
export function roof(level: number, color: string, paint: Paint): Piece {
  const ROOF_COLOR = ROOFS[paint.roof], k = new Kit(9), r = rooms(level), y = floorsOf(level) * FLOOR, w = r.w, d = r.d, z = r.z; k.m.box(r.x, y, z + 1, w + 8, 4, d + 8, P.trim, { jitter: 0.015 }).box(r.x, y + 4, z + 1, w + 22, 9, d + 20, ROOF_COLOR, { jitter: 0.02 }).box(r.x, y + 13, z - 2, w + 2, 3, d - 4, mix(ROOF_COLOR, '#ffffff', 0.14), { jitter: 0.02 });
  const t = y + 15, left = r.x - w / 2, right = r.x + w / 2;
  if (level < 2) k.m.box(right - 26, t, z - d * 0.2, 16, 24, 16, P.trim).box(right - 26, t + 22, z - d * 0.2, 21, 5, 21, '#b9566a'); if (level === 1) k.m.box(left + 30, t, z - 14, 40, 14, 28, '#e6dff5').add('cylinder', '#6b6596', { x: left + 30, y: t + 15, z: z - 14, sx: 11, sy: 3, sz: 11 });
  if (level >= 2) k.m.box(right - 46, t, z - 20, 6, 22, 6, '#e6dff5').add('cone6', '#f3eefc', { x: right - 46, y: t + 34, z: z - 16, rx: -2.2, sx: 24, sy: 14, sz: 24 }).add('ico0', '#ff6a5a', { x: right - 46, y: t + 44, z: z - 3, s: 4.4 });
  if (level >= 2) for (let i = 0; i < Math.min(3, level - 1); i++) { const x = r.x - 30 + i * 50 - (level > 3 ? 20 : 0); k.m.box(x, t, z - 18, 40, 17, 36, '#e6dff5').add('cylinder', '#6b6596', { x, y: t + 18, z: z - 18, sx: 14, sy: 4, sz: 14 }); }
  // Its flag, in the colour of its bit.
  if (level >= 1) k.m.box(left + (level === 1 ? 70 : 34), t, z - 20, 4, 62, 4, '#e6dff5').box(left + (level === 1 ? 86 : 51), t + 40, z - 20, 30, 20, 2.6, color, { jitter: 0.02 }).add('ico0', GOLD, { x: left + (level === 1 ? 70 : 34), y: t + 64, z: z - 20, s: 4 });
  return k.build();
}

/** The tokens and the weapons, apart from the walls because they change with each match. */
export function belongings(level: number, tokens: number, guns: readonly Gun[], gear: Gear = NO_GEAR): Piece {
  const k = new Kit(3), r = rooms(level), y = SLAB, from = r.left + 4 + HOUSES[level]!.slots[0]! * 40, list = tanks(level, tokens), wide = (r.right - from) / list.length, R = Math.min(22, wide / 2 - 2), H = level < 3 ? 24 : 54, coin = tokenModel();
  list.forEach((full, i) => {
    const x = from + (i + 0.5) * wide, z = r.front - 50, h = full * H; k.m.add('cylinder', '#7a6aa8', { x, y: y + 3, z, sx: R + 2, sy: 6, sz: R + 2 }).add('cylinder', '#7a6aa8', { x, y: y + H + 9, z, sx: R + 1, sy: 5, sz: R + 1 }).add('cylinder', GOLD, { x, y: y + H + 13, z, sx: R * 0.4, sy: 4, sz: R * 0.4 });
    for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU, b = ((q + 1) / 10) * TAU, p = (t: number, v: number) => [x + Math.cos(t) * R, y + v, z + Math.sin(t) * R] as const; k.c.quad(p(b, 6), p(a, 6), p(a, H + 7), p(b, H + 7), '#dff4ff', 0.02); }
    if (!full) return; if (h > 6) k.m.add('cylinder', '#e2a92e', { x, y: y + 6 + (h - 4) / 2, z, sx: R - 5, sy: h - 4, sz: R - 5 });
    // Against the glass and on top there are real ones. In the middle nobody sees them.
    for (let q = 0; q < h * 0.62; q++) { const a = 0.1 + k.rng.next() * (Math.PI - 0.2); k.put(coin, x + Math.cos(a) * (R - 5), y + 8 + k.rng.next() * Math.max(1, h - 6), z + Math.sin(a) * (R - 5), 5.6, [k.rng.next() - 0.5, Math.PI / 2 - a + k.rng.next() - 0.5, k.rng.next() * 6]); }
    for (let q = 0; q < 9; q++) { const a = k.rng.next() * TAU, c = Math.sqrt(k.rng.next()) * (R - 7); k.put(coin, x + Math.cos(a) * c, y + 5 + h, z + Math.sin(a) * c, 5.6, [1.2 + k.rng.next() * 0.6, k.rng.next() * 6, 0]); }
  });
  // What no longer fits in the tanks.
  if (level >= 3 && tokens >= 5000) { const x = r.right - 34, z = r.front - 22; k.put(boxModel('chest', true), x, y, z, 0.86).put(boxModel('lid', true), x, y + 19, z - 14.6, 0.86, [-0.95, 0, 0]); for (let q = 0; q < 16; q++) k.put(coin, x + (k.rng.next() - 0.5) * 36, y + 19 + k.rng.next() * 6, z + (k.rng.next() - 0.5) * 20, 6, [1 + k.rng.next(), k.rng.next() * 6, 0]); }
  const { loft } = HOUSES[level]!, up = floorAt(floorsOf(level) - 1), board = r.front - 76; if (!loft) k.m.box((from + r.right) / 2, y + 42, board, r.right - from - 4, 31, 3, '#f6cf7a').box((from + r.right) / 2, y + 40, board + 1, r.right - from, 3, 6, P.crate2).box((from + r.right) / 2, y + 73, board + 1, r.right - from, 3, 6, P.crate2);
  onShow(guns, level).forEach(({ id, skin }, i) => {
    const long = id === 'sniper' ? 16 : id === 'katana' ? 17 : 21; k.put(weaponModel(id, skin, false), loft ? r.left + 100 - 86 + (i % 4) * 47 : from + (r.right - from) / 2 - 20, loft ? up + 57 - Math.floor(i / 4) * 15 : y + 63 - i * 12, loft ? r.back + 8 : board + 6, loft ? long : long * 1.02, [0, Math.PI / 2, 0]);
  });
  // One looks from above, and the floor hides the highest part of the wall. So the consumables are under the weapons, and the armour hangs over the sofa.
  const { armor, patches, ammo } = gearOnShow(gear, level), shelf = loft ? up + 12 : y + 43, size = loft ? 7 : 4.6; if (loft && patches.length) { k.m.box(r.left + 98, up + 9, r.back + 20, 196, 3, 22, P.crate); for (const x of [8, 98, 188]) k.m.box(r.left + x, up, r.back + 20, 5, 9, 18, P.crate2); }
  patches.forEach((p, i) => k.put(patchModel(p), loft ? r.left + 37 + i * 11.6 : from + 8 + i * 9, shelf + size * 0.62, loft ? r.back + 22 : board + 5, size)); ammo.forEach((a, i) => k.put(ammoModel(a), r.left + 46 + i * 35, up + 8, r.back + 54, 10));
  armor.forEach((a, i) => { const x = loft ? r.right - 84 + i * 23.5 : r.right - 13, h = loft ? up + 52 : shelf + 6; if (loft) k.m.box(x, h + 1, r.back + 3, 4, 4, 6, P.crate2); k.put(armorModel(a), x, h, loft ? r.back + 13 : board + 8, loft ? 9 : 6.4); });
  return k.build();
}
/** Where the armoury is, for knowing when somebody points at it: the board on the ground floor or the wall of the loft. */
export function rackOf(level: number): Box {
  const r = rooms(level), from = r.left + 4 + HOUSES[level]!.slots[0]! * 40; return HOUSES[level]!.loft ? { x: r.left + 100, y: floorAt(floorsOf(level) - 1), z: (r.back + r.front) / 2, w: 200, h: FLOOR - SLAB, d: r.front - r.back } : { x: (from + r.right) / 2, y: SLAB + 42, z: r.front - 72, w: r.right - from, h: FLOOR - SLAB - 42, d: 16 };
}

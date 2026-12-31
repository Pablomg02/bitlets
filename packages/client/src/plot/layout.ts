/** Where everything of a plot stands in the world, as plain numbers. The middle of the plot is the origin and the street is towards +z. */
import { HOUSES, METRE, PLOT, areaOf, houseArea, type Area, type Spot, type ThingId, type Turn } from '@bitlets/shared';

export const HALF = (PLOT.cells * METRE) / 2;
/** Height of each floor of the house, of what one stands on and of the roof. */
export const FLOOR = 92, SLAB = 6, ROOF = 14;
/** How thick the walls are. */
export const WALL = 8;
/** Where a cell starts. */
export const edge = (cell: number) => cell * METRE - HALF;
/** The cell under a place, which may be out of the plot. */
export const cellAt = (v: number) => Math.floor((v + HALF) / METRE);

export interface Place { x: number; y: number; z: number; turn: Turn }
const middle = ({ x, y, w, d }: Area) => ({ x: edge(x) + (w * METRE) / 2, z: edge(y) + (d * METRE) / 2 });

/** The inside of the house: its sides, its back wall and its front. However deep it is outside, the wall is never far from the front: seen from above, each floor would hide the one below. */
const DEEP = 104;
export function rooms(level: number) { const a = houseArea(level), { x, z } = middle(a), w = a.w * METRE, d = a.d * METRE; return { x, z, w, d, left: x - w / 2 + WALL, right: x + w / 2 - WALL, back: z + d / 2 - Math.min(DEEP, d - WALL), front: z + d / 2 }; }
export const floorsOf = (level: number) => { const { slots, loft } = HOUSES[level]!; return slots.length + (loft ? 1 : 0); };
export const floorAt = (floor: number) => floor * FLOOR + SLAB;
export const topOf = (level: number) => floorsOf(level) * FLOOR + ROOF;
/** On the ground floor the servers leave room for the tokens. Upstairs they have the whole wall. */
export const pitchOf = (level: number, floor: number) => { const r = rooms(level); return floor === 0 ? 40 : (r.right - r.left) / HOUSES[level]!.slots[floor]!; };
export function slotAt(level: number, floor: number, i: number): Place { const r = rooms(level), p = pitchOf(level, floor); return { x: r.left + (floor === 0 ? 2 : 0) + (i + 0.5) * p, y: floorAt(floor), z: r.front - 52, turn: 0 }; }
export function placeOf(kind: ThingId, s: Spot, level: number): Place { return s.floor === null ? { ...middle(areaOf(kind, s)), y: 0, turn: s.turn } : slotAt(level, s.floor, s.x); }

/** A box from its middle on the ground, for knowing what somebody points at. */
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number }
export interface Ray { from: readonly [number, number, number]; to: readonly [number, number, number] }
/** How far along the ray it goes into the box, or null. */
export function into({ from, to }: Ray, b: Box): number | null {
  let near = 0, far = Infinity; const low = [b.x - b.w / 2, b.y, b.z - b.d / 2], size = [b.w, b.h, b.d];
  for (let i = 0; i < 3; i++) { const f = from[i]!, t = to[i]!, a = low[i]!, z = a + size[i]!; if (Math.abs(t) < 1e-9) { if (f < a || f > z) return null; continue; } const p = (a - f) / t, q = (z - f) / t; near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q)); }
  return near <= far ? near : null;
}

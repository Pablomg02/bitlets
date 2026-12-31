/**
 * The camera of the plot, as plain numbers. It always looks from the street, and moves over the plane of the picture: what one drags stays under the finger, also when that is the tenth floor. It cannot
 * get lost, because it never leaves the plot nor goes further away than what fits all of it.
 */
import { clamp, lerp } from '@bitlets/shared';
import { HALF, topOf, type Ray } from './layout.ts';

export const LENS = 29;
const T = Math.tan((LENS * Math.PI) / 360);
/** `u` is to the right, `v` up over the picture and `far` the distance to its plane, which goes through the middle of the plot. `pitch` is how much it looks down. */
export interface Eye { u: number; v: number; far: number; pitch: number }
/** The window, and the part of it that no panel covers. */
export interface Frame { width: number; height: number; x: number; y: number; w: number; h: number }
export type Point = readonly [number, number, number];
/** Looking at the house, building on the ground and building inside. */
export const PITCH = { home: 0.27, ground: 0.86, inside: 0.2 } as const;
const NEAREST = 420;

/** Dots of the window for something as big as its distance. */
const focal = (f: Frame) => f.height / (2 * T);
const across = (p: Point, e: Eye): Point => { const s = Math.sin(e.pitch), c = Math.cos(e.pitch); return [p[0] - e.u, p[1] * c - p[2] * s - e.v, e.far - (p[1] * s + p[2] * c)]; };
/** Where something is seen, and how far away. */
export function project(p: Point, e: Eye, f: Frame): Point { const [x, y, d] = across(p, e), k = focal(f) / d; return [f.x + f.w / 2 + x * k, f.y + f.h / 2 - y * k, d]; }
/** Where it is. */
export function standing(e: Eye): Point { const s = Math.sin(e.pitch), c = Math.cos(e.pitch); return [e.u, e.v * c + e.far * s, e.far * c - e.v * s]; }
export function ray(x: number, y: number, e: Eye, f: Frame): Ray {
  const s = Math.sin(e.pitch), c = Math.cos(e.pitch), k = 1 / focal(f), a = (x - f.x - f.w / 2) * k, b = (f.y + f.h / 2 - y) * k; return { from: standing(e), to: [a, b * c - s, -b * s - c] };
}
/** The place of the ground under a dot of the window, or null if it is the sky. */
export function groundAt(x: number, y: number, e: Eye, f: Frame): { x: number; z: number } | null { const { from, to } = ray(x, y, e, f); if (to[1] > -0.01) return null; const k = -from[1] / to[1]; return { x: from[0] + to[0] * k, z: from[2] + to[2] * k }; }

/** As close as it can be with all the points inside of the free part. */
export function fit(points: readonly Point[], pitch: number, f: Frame): Eye {
  const s = Math.sin(pitch), c = Math.cos(pitch), k = focal(f), kx = (2 * k) / f.w, ky = (2 * k) / f.h; let left = -Infinity, right = -Infinity, low = -Infinity, high = -Infinity;
  for (const [x, y, z] of points) { const b = y * s + z * c, v = y * c - z * s; left = Math.max(left, b - x * kx); right = Math.max(right, b + x * kx); low = Math.max(low, b - v * ky); high = Math.max(high, b + v * ky); }
  return { u: (right - left) / (2 * kx), v: (high - low) / (2 * ky), far: Math.max((left + right) / 2, (low + high) / 2), pitch };
}
export const cornersOf = (x0: number, x1: number, y1: number, z0: number, z1: number): Point[] => [x0, x1].flatMap((x) => [0, y1].flatMap((y) => [z0, z1].map((z): Point => [x, y, z])));
/** The whole plot, with the street and the roof. */
export const everything = (level: number, pitch: number, f: Frame) => fit([...cornersOf(-HALF - 20, HALF + 20, 0, -HALF, HALF + 30), ...cornersOf(-160, 160, topOf(level) + 60, -HALF + 40, -HALF + 240)], pitch, f);
/** What one sees when coming in: the house and, if there is room, the garden. A narrow window looks at the house, because all of the plot would be tiny. */
export function arrival(level: number, f: Frame): Eye {
  const all = everything(level, PITCH.home, f), wide = Math.max(230, 110 + topOf(level) * 0.42), near = fit([...cornersOf(-wide, wide, 0, -HALF, -20), ...cornersOf(-160, 160, topOf(level) + 50, -HALF + 40, -HALF + 240)], PITCH.home, f), { w, h } = f;
  return w / h > 1.25 ? { ...all, ...mixed(all, near, (level < 2 ? 0.28 : 0.06) + (h < 330 ? 0.24 : 0)) } : { ...near, ...mixed(all, near, 0.86) };
}
const mixed = (a: Eye, b: Eye, k: number): Eye => ({ u: lerp(a.u, b.u, k), v: lerp(a.v, b.v, k), far: lerp(a.far, b.far, k), pitch: lerp(a.pitch, b.pitch, k) });
export const toward = (a: Eye, b: Eye, dt: number, pace = 7): Eye => mixed(a, b, 1 - Math.exp(-dt * pace));

export function kept(e: Eye, level: number, f: Frame): Eye {
  const s = Math.sin(e.pitch), c = Math.cos(e.pitch), most = everything(level, e.pitch, f).far * 1.08; return { u: clamp(e.u, -HALF, HALF), v: clamp(e.v, -HALF * s, Math.max((topOf(level) + 10) * c + (HALF - 160) * s, HALF * s)), far: clamp(e.far, Math.min(NEAREST, most), most), pitch: e.pitch };
}
/** Drags the picture so many dots. */
export const panned = (e: Eye, dx: number, dy: number, f: Frame): Eye => { const k = e.far / focal(f); return { ...e, u: e.u - dx * k, v: e.v + dy * k }; };
/** Goes `k` times further away without moving what is under a dot of the window. */
export function zoomed(e: Eye, k: number, x: number, y: number, level: number, f: Frame): Eye { const far = kept({ ...e, far: e.far * k }, level, f).far, q = (e.far - far) / focal(f); return { ...e, far, u: e.u + (x - f.x - f.w / 2) * q, v: e.v + (f.y + f.h / 2 - y) * q }; }
/** Looks at a point from another height. */
export const facing = (p: Point, pitch: number, far: number): Eye => { const s = Math.sin(pitch), c = Math.cos(pitch); return { u: p[0], v: p[1] * c - p[2] * s, far: far + p[1] * s + p[2] * c, pitch }; };

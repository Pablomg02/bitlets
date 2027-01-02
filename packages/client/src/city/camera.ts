/**
 * The camera of the city: one single movement between the whole hill and a street, as plain numbers. `k` is how close it is: 0 is the hill, 1 the street and more than 1 the house. In between it goes
 * towards what it looks at as if it were coming closer in a straight line, and what is in the middle of the picture stays there.
 */
import { clamp, lerp } from '@bitlets/shared';
import { cornersOf, facing, fit, standing, type Eye, type Frame, type Point } from '../plot/camera.ts';
import { HALF, topOf } from '../plot/layout.ts';
import { DEEP, GAP, SITES, TERRACES, nearest } from './layout.ts';
import { PEAK, PLACES } from './monuments.ts';

/** `x` is along the terrace and `row` which one: it has decimals on the way from one to another. `up` is what part of the house one looks at from close, from the door to the roof. */
export interface Stand { x: number; row: number; k: number; up: number; /** From 0 to 1, how close one is to what the city builds, at the place that `x` says. It counts more than the rest. */ peak?: number }
/** What the camera looks at, from how far and how much down. */
interface Pose { p: Point; far: number; pitch: number }
export const CLOSEST = 1.8;
/** Looking at the hill, on a phone that stands and at a street. */
const PITCH = { hill: 0.3, tall: 0.5, street: 0.285, close: 0.2, peak: 0.2 } as const;
/** So that a small house does not come so close that one loses its neighbours, and room for its name. */
const LEAST = 330, NAME = 95;
/** The least dots from one house to the next, seen from afar, so that their names fit. */
const APART = 92;
const ease = (k: number) => k * k * (3 - 2 * k), mid = (a: number, b: number, k: number) => a * (b / a) ** k;
const between = (a: Pose, b: Pose, k: number): Pose => ({ p: [lerp(a.p[0], b.p[0], k), lerp(a.p[1], b.p[1], k), lerp(a.p[2], b.p[2], k)], far: mid(a.far, b.far, k), pitch: lerp(a.pitch, b.pitch, k) });
/** The same as an `Eye`, with a point at some depth in the middle of the picture. */
function poseOf(e: Eye, z: number): Pose { const [x, y, d] = standing(e), c = Math.cos(e.pitch), far = (d - z) / c; return { p: [x, y - far * Math.sin(e.pitch), z], far, pitch: e.pitch }; }

/** The corners of what has to be in sight from afar, up to so far from the middle. */
const hill = (wide: number): Point[] => SITES.filter((s) => Math.abs(s.x) <= wide + 1).flatMap(({ x, y, z }) => cornersOf(-HALF, HALF, 0, -HALF, HALF + 190).map(([a, b, c]): Point => [clamp(x + a, -wide - HALF, wide + HALF), y + b, z + c]));
const SKYLINE: Point = [0, TERRACES.at(-1)!.y + topOf(6) + 150, TERRACES.at(-1)!.z - 200], WATER: Point = [0, -120, HALF + 560];

/** The camera of a city in a window. `houses` are the levels of them, by seat. It is worked out once for each window. */
export class Lens {
  readonly frame: Frame; /** How far one can go away: 0, or less where the hill does not fit at first. */ readonly least: number;
  private all: Pose; private start: Pose; private near: Pose[]; /** How far to each side one can go up there. */ readonly side: number;
  constructor(houses: readonly number[], f: Frame) {
    this.frame = f; const tall = f.w / f.h < 1.1, pitch = tall ? PITCH.tall : PITCH.hill, most = Math.max(...SITES.map((s) => Math.abs(s.x))), whole = fit([...hill(most), SKYLINE, WATER], pitch, f), some = fit([...hill(1.05 * GAP), SKYLINE, WATER], pitch, f);
    // Standing, all of the hill at once would be too small to read the names. It shows as much as it can, and one can go to the sides or see it all.
    const { p: [, y], pitch: down } = poseOf(some, -DEEP), far = Math.max(some.far, (f.height * GAP) / (2 * Math.tan((29 * Math.PI) / 360) * APART)), closer = tall && far < whole.far * 0.92; this.all = poseOf(whole, -DEEP); this.start = closer ? { p: [0, y, -DEEP], far, pitch: down } : this.all; this.least = closer ? -1 : 0; this.side = Math.max(0, most + HALF - this.across(this.start.far) / 2);
    const wide = f.w / f.h > 1.1 ? HALF + 24 : HALF - 60; this.near = SITES.map(({ seat, x, y, z }) => { const top = Math.max(LEAST, topOf(houses[seat]!)) + NAME, e = fit([...cornersOf(-wide, wide, 0, -HALF, HALF + (tall ? 90 : 60)), ...cornersOf(-170, 170, top, -HALF + 40, -HALF + 200)].map(([a, b, c]): Point => [x + a, y + b, z + c]), PITCH.street, f); return poseOf(e, z - HALF + 200); });
    this.tops = SITES.map((s) => topOf(houses[s.seat]!));
    const e = fit(cornersOf(-190, 190, 640, -130, 190).map(([a, b, c]): Point => [a, PEAK.y + b, PEAK.z + c]), PITCH.peak, f); this.top = poseOf(e, PEAK.z);
  }
  private tops: number[]; private top: Pose;
  /** How wide the picture is at a distance. */
  across(far: number) { return (far * 2 * Math.tan((29 * Math.PI) / 360) * this.frame.w) / this.frame.height; }
  /** In front of a place of a street, which may be between two houses. */
  private street(row: number, x: number): Pose {
    const { first, last } = TERRACES[row]!, a = nearest(row, x), b = nearest(row, x < a.x ? a.x - GAP : a.x + GAP), k = a === b ? 0 : ease(clamp(Math.abs(x - a.x) / GAP, 0, 1)), o = between(this.near[a.seat]!, this.near[b.seat]!, k); return { ...o, p: [clamp(x, first - 60, last + 60), o.p[1], o.p[2]] };
  }
  private pose({ x, row, up }: Stand, stop: number): Pose {
    if (stop < 0) return this.all; if (stop === 0) return { ...this.start, p: [this.start.p[0] + clamp(x, -this.side, this.side), this.start.p[1], this.start.p[2]] };
    const low = clamp(Math.floor(row), 0, TERRACES.length - 1), high = Math.min(TERRACES.length - 1, low + 1), at = between(this.street(low, x), this.street(high, x), row - low); if (stop === 1) return at;
    const site = nearest(Math.round(row), x), top = this.tops[site.seat]!; return { p: [at.p[0], lerp(site.y + 30, site.y + Math.max(80, top - 60), up), at.p[2] + 20], far: Math.max(520, at.far * 0.34), pitch: PITCH.close };
  }
  /** Where the camera is. */
  eye(s: Stand): Eye { const o = this.at(s), peak = ease(clamp(s.peak ?? 0, 0, 1)), to = peak ? between(o, { ...this.top, p: [s.x, this.top.p[1], this.top.p[2]] }, peak) : o; return facing(to.p, to.pitch, to.far); }
  private at(s: Stand): Pose {
    const k = clamp(s.k, this.least, CLOSEST), stop = Math.min(1, Math.floor(k)), a = this.pose(s, stop), b = this.pose(s, stop + 1), t = k - stop, far = mid(a.far, b.far, t), w = Math.abs(a.far - b.far) < 1 ? t : (a.far - far) / (a.far - b.far), o = between(a, b, w);
    return { ...o, far };
  }
  /** Dots of the window for each unit at the distance that one looks at. */
  scale(s: Stand) { return this.frame.w / this.across(this.distance(s)); }
  distance(s: Stand) { const k = clamp(s.k, this.least, CLOSEST), stop = Math.min(1, Math.floor(k)); return mid(this.pose(s, stop).far, this.pose(s, stop + 1).far, k - stop); }
  /** How much closer it is to come `ratio` times closer. */
  closer(ratio: number, s: Stand) { const stop = clamp(Math.floor(s.k), this.least, 1); return Math.log(ratio) / Math.log(Math.max(1.05, this.pose(s, stop).far / this.pose(s, stop + 1).far)); }
  /** As far as one can go. */
  kept(s: Stand): Stand { const { first, last } = TERRACES[Math.round(clamp(s.row, 0, TERRACES.length - 1))]!, street = s.k >= 0.5, side = Math.max(this.side, 0); return { peak: clamp(s.peak ?? 0, 0, 1), x: (s.peak ?? 0) >= 0.5 ? clamp(s.x, Math.min(...PLACES), Math.max(...PLACES)) : street ? clamp(s.x, first, last) : clamp(s.x, Math.min(-side, first), Math.max(side, last)), row: clamp(s.row, 0, TERRACES.length - 1), k: clamp(s.k, this.least, CLOSEST), up: clamp(s.up, 0, 1) }; }
}

/** Goes from one number to another as something with weight: it starts and stops softly, however often its goal changes. */
export function glide(now: number, to: number, speed: number, time: number, dt: number): [number, number] {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = now - to, q = (speed + w * d) * dt; return [to + (d + q) * e, (speed - w * q) * e];
}
/** On a long way it rises to see where it goes, and comes down again: from one end of the city to the other nothing rushes past. In plots. */
export const hop = (dx: number, rows: number) => 0.8 * ease(clamp((Math.hypot(dx / GAP, rows * 1.4) - 1.15) / 2.6, 0, 1));

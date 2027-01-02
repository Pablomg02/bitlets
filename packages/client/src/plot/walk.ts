/** One's own bit walks around its plot. It never goes through anything, and stops now and then to look at what there is. */
import { DOORWAY, METRE, PLOT, areaOf, houseArea, overlap, thingOf, type Plot, type Rng } from '@bitlets/shared';
import { cellAt, edge } from './layout.ts';

const N = PLOT.cells, PACE = 74, TURNING = 9;
/** One takes it faster than it goes by itself. `WIDE` is how close to something it gets, and `ALONE` the seconds without being told anything until it walks by itself again. */
const HURRY = 150, WIDE = 11, ALONE = 10;
/** The cells where one can stand: what is free and what is flat. */
export function open(plot: Plot): Uint8Array {
  const free = new Uint8Array(N * N).fill(1), fill = (a: { x: number; y: number; w: number; d: number }) => { for (let y = a.y; y < a.y + a.d; y++) for (let x = a.x; x < a.x + a.w; x++) free[y * N + x] = 0; };
  for (const t of plot.things) if (t.floor === null && !thingOf(t.kind).flat) fill(areaOf(t.kind, t)); fill(houseArea(plot.house)); return free;
}
/** The way from one cell to another, without the first one, or null if there is none. */
export function route(free: Uint8Array, from: number, to: number): number[] | null {
  if (from === to) return []; const back = new Int16Array(N * N).fill(-1), queue = [from]; back[from] = from;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q]!, x = c % N, y = (c - x) / N;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const u = x + dx, v = y + dy, n = v * N + u; if (u < 0 || v < 0 || u >= N || v >= N || !free[n] || back[n] !== -1) continue; back[n] = c; if (n === to) { const way = [n]; for (let k = c; k !== from; k = back[k]!) way.unshift(k); return way; } queue.push(n); }
  }
  return null;
}
/** How somebody else than one's own bit goes around: its pace, the seconds that it stops, how many cells away it goes and, if it wants to be somewhere, where. */
export interface Gait { pace: number; rests: readonly [number, number]; reach: number; goal?(): { x: number; z: number } | null }
const OWN: Gait = { pace: PACE, rests: [1.5, 5.5], reach: 8 };
const middle = (c: number) => ({ x: edge(c % N) + METRE / 2, z: edge(Math.floor(c / N)) + METRE / 2 });

export class Walker {
  x = METRE / 2; z = edge(DOORWAY.y) + METRE * 4.5; a = Math.PI / 2; vx = 0; vz = 0; phase = 0; /** Stays where it is once it has arrived. */ wait = false;
  private free: Uint8Array; private way: number[] = []; private rest = 2.5; private rng: Rng; private gait: Gait;
  constructor(plot: Plot, rng: Rng, gait = OWN) { this.free = open(plot); this.rng = rng; this.gait = gait; }
  /** Starts anywhere that is free. */
  scatter() { const spots = [...this.free.keys()].filter((c) => this.free[c]); if (spots.length) Object.assign(this, middle(this.rng.pick(spots))); this.rest = this.rng.next() * 2; }
  private get cell() { const c = (v: number) => Math.min(N - 1, Math.max(0, cellAt(v))); return c(this.z) * N + c(this.x); }
  /** Something has changed. If there is something on top of it now, it steps aside at once. */
  update(plot: Plot) {
    this.free = open(plot); this.way = []; if (this.free[this.cell]) return;
    const here = this.cell, spots = [...this.free.keys()].filter((c) => this.free[c]), away = (c: number) => Math.hypot((c % N) - (here % N), Math.floor(c / N) - Math.floor(here / N)); const to = spots.sort((p, q) => away(p) - away(q))[0]; if (to !== undefined) Object.assign(this, middle(to));
  }
  /** Where they push it, each from -1 to 1, or nowhere. */
  push: { x: number; z: number } = { x: 0, z: 0 }; private alone = 0; private quick = false;
  /** Whether somebody is leading it. */
  get led() { return this.alone > 0; }
  /** Somebody sends it to a place. */
  send(x: number, z: number) { this.visit(x, z, true); }
  /** Goes to have a look at a place, or as close as it can get. If somebody is leading it, it does not go anywhere else. */
  visit(x: number, z: number, told = false) { if (told) this.alone = ALONE; else if (this.led) return; const c = [...this.free.keys()].filter((k) => this.free[k]).map((k) => ({ k, d: Math.hypot(middle(k).x - x, middle(k).z - z) })).sort((p, q) => p.d - q.d).slice(0, 12); for (const { k } of c) { const way = route(this.free, this.cell, k); if (way) { this.way = way; this.rest = 0; this.quick = told; return; } } }
  step(dt: number) {
    const { x: px, z: pz } = this.push, hard = Math.hypot(px, pz); if (hard > 0.05) { this.alone = ALONE; this.way = []; this.rest = 1.5; this.steer((px / Math.max(1, hard)) * HURRY, (pz / Math.max(1, hard)) * HURRY, dt); return; }
    if (this.alone > 0) { this.alone -= dt; if (!this.way.length) { this.vx = this.vz = 0; this.rest = 0.5; return; } }
    if (this.rest > 0) {
      this.rest -= dt; this.vx = this.vz = 0; this.turn(Math.PI / 2, dt); if (this.rest > 0) return; if (this.wait) { this.rest = 0.5; return; }
      const { goal, rests, reach } = this.gait, at = goal?.(); if (at) { this.visit(at.x, at.z); if (!this.way.length) this.rest = rests[0]; return; }
      const spots = [...this.free.keys()].filter((c) => this.free[c] && Math.hypot((c % N) - (this.cell % N), Math.floor(c / N) - Math.floor(this.cell / N)) < reach); for (let i = 0; i < 4 && !this.way.length && spots.length; i++) this.way = route(this.free, this.cell, this.rng.pick(spots)) ?? []; this.quick = false; if (!this.way.length) this.rest = 1;
      return;
    }
    const next = this.way[0]; if (next === undefined) { const [least, most] = this.gait.rests; this.rest = this.wait ? 0.5 : least + this.rng.next() * (most - least); return; }
    const to = middle(next), dx = to.x - this.x, dz = to.z - this.z, d = Math.hypot(dx, dz), pace = this.quick ? HURRY : this.gait.pace, go = pace * dt; if (d <= go) { this.x = to.x; this.z = to.z; this.way.shift(); return; }
    this.vx = (dx / d) * pace; this.vz = (dz / d) * pace; this.x += this.vx * dt; this.z += this.vz * dt; this.phase += (dt * 9 * pace) / PACE; this.turn(Math.atan2(dz, dx), dt);
  }
  /** Slides along whatever it touches. */
  private steer(vx: number, vz: number, dt: number) {
    const can = (x: number, z: number) => [[-WIDE, -WIDE], [WIDE, -WIDE], [-WIDE, WIDE], [WIDE, WIDE]].every(([a, b]) => { const u = cellAt(x + a!), v = cellAt(z + b!); return u >= 0 && v >= 0 && u < N && v < N && (this.free[v * N + u] || v * N + u === this.cell); }), { x, z } = this; if (can(x + vx * dt, z)) this.x += vx * dt; if (can(this.x, z + vz * dt)) this.z += vz * dt;
    this.vx = (this.x - x) / dt; this.vz = (this.z - z) / dt; this.phase += dt * 9 * Math.min(1.6, Math.hypot(this.vx, this.vz) / PACE); this.turn(Math.atan2(vz, vx), dt);
  }
  private turn(to: number, dt: number) { const d = Math.atan2(Math.sin(to - this.a), Math.cos(to - this.a)); this.a += d * Math.min(1, dt * TURNING); }
}

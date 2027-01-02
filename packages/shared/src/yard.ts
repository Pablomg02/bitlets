/**
 * A plot as the ground of a simulation: what stops whoever walks, what stops bullets and which way the servers are. The middle of the plot is the origin and the street is towards +y, as where it is drawn. It knows
 * nothing about who attacks.
 */
import { PLOT, areaOf, houseArea, thingOf, type Area, type Plot, type Thing, type ThingId } from './plot.ts';
import { METRE, type Ground } from './world.ts';

export const YARD = {
  /** From the middle to each edge of the plot, how much further somebody who defends it can go, and from how much further they come. */ half: (PLOT.cells * METRE) / 2, edge: 30, from: 90,
  /** How many cells more it counts to go through something than around it. It is only a detour: what there is in a garden neither stops nor slows down whoever attacks. */ detour: 1.5,
} as const;
/** What is outside in a plot, and how big the house is: all that counts of it here. */
export interface YardPlan { house: number; things: readonly Pick<Thing, 'id' | 'kind' | 'x' | 'y' | 'turn' | 'level'>[] }
export const yardPlan = ({ house, things }: Pick<Plot, 'house' | 'things'>): YardPlan => ({ house, things: things.filter((t) => t.floor === null).map(({ id, kind, x, y, turn, level }) => ({ id, kind, x, y, turn, ...(level ? { level } : {}) })) });

/** A place, and a block on the ground from its corner. */
export interface Place { x: number; y: number }
export interface Block extends Place { w: number; h: number }
const N = PLOT.cells, { half: HALF, edge: EDGE } = YARD, WALL = 1, THING = 2, WATER = 4;
const cell = (v: number) => Math.floor((v + HALF) / METRE), within = (i: number) => i >= 0 && i < N;
const blockOf = ({ x, y, w, d }: Area): Block => ({ x: x * METRE - HALF, y: y * METRE - HALF, w: w * METRE, h: d * METRE });
export const middleOf = (kind: ThingId, t: Pick<Thing, 'x' | 'y' | 'turn'>): Place => { const b = blockOf(areaOf(kind, t)); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
/** With `Math.sqrt`, which is the same to the last digit everywhere, and not `Math.hypot`. */
export const apart = (a: Place, b: Place) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
/** The closest place of a block to somewhere. */
export const closestIn = (b: Block, { x, y }: Place): Place => ({ x: Math.max(b.x, Math.min(b.x + b.w, x)), y: Math.max(b.y, Math.min(b.y + b.h, y)) });
const wet = (kind: ThingId) => kind === 'pond' || kind === 'duckpool';

export class Yard implements Ground {
  readonly machines = []; readonly stalls = []; readonly vehicles = [];
  /** Where the servers are: the house and each megaserver. */
  readonly servers: Block[];
  private cells = new Uint8Array(N * N);
  /** For each cell, how far the servers are. */
  private far = new Float32Array(N * N).fill(Infinity);

  constructor({ house, things }: YardPlan) {
    const fill = ({ x, y, w, d }: Area, what: number) => { for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) this.cells[j * N + i]! |= what; }, homes = [houseArea(house)];
    // Only what is as big as a building stops anybody, or a bullet. Otherwise nobody could move in a full garden.
    for (const t of things) { const s = thingOf(t.kind), a = areaOf(t.kind, t); if (s.compute) homes.push(a); else if (wet(t.kind)) fill(a, WATER); else if (!s.flat && !s.low) fill(a, t.kind === 'reactor' ? WALL : THING); }
    for (const a of homes) fill(a, WALL); this.servers = homes.map(blockOf); this.measure(homes);
  }

  /** How far each cell is from the servers, going around what is in the way while it is not too long. */
  private measure(homes: readonly Area[]) {
    const { far, cells } = this, queue: number[] = []; for (const { x, y, w, d } of homes) for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) { far[j * N + i] = 0; queue.push(j * N + i); }
    // There are few cells, and each one goes back to the queue only when there is a shorter way.
    for (let at = 0; at < queue.length; at++) {
      const c = queue[at]!, i = c % N, j = (c - i) / N;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || !within(i + a) || !within(j + b)) continue; const k = (j + b) * N + i + a, d = far[c]! + (a && b ? 1.4 : 1) + (cells[k]! & WALL ? 30 : cells[k]! & THING ? YARD.detour : 0); if (d < far[k]! - 1e-3) { far[k] = d; queue.push(k); } }
    }
  }
  /** The next place on the way to the servers. From outside the plot, straight into it. */
  next({ x, y }: Place): Place {
    const i = cell(x), j = cell(y), mid = (c: number) => (c + 0.5) * METRE - HALF; if (!within(i) || !within(j)) return { x: mid(Math.max(0, Math.min(N - 1, i))), y: mid(Math.max(0, Math.min(N - 1, j))) };
    let best = Infinity, u = i, v = j; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!within(i + a) || !within(j + b)) continue; const d = this.far[(j + b) * N + i + a]!; if (d < best) { best = d; u = i + a; v = j + b; } } return { x: mid(u), y: mid(v) };
  }
  /** Whether a cell of the edge is free, for somebody to come in by it. */
  isOpen(i: number, j: number) { return within(i) && within(j) && !(this.cells[j * N + i]! & (WALL | THING)); }

  /* ---------- As the island ---------- */
  private has(x: number, y: number, what: number) { const i = cell(x), j = cell(y); return within(i) && within(j) && (this.cells[j * N + i]! & what) !== 0; }
  inPond(x: number, y: number) { return this.has(x, y, WATER); }
  insideWall(x: number, y: number) { return this.has(x, y, WALL); }
  free(x: number, y: number, r: number) {
    if (Math.max(Math.abs(x), Math.abs(y)) + r > HALF + EDGE) return false;
    for (let j = cell(y - r); j <= cell(y + r); j++) for (let i = cell(x - r); i <= cell(x + r); i++) { if (!within(i) || !within(j) || !(this.cells[j * N + i]! & WALL)) continue; const p = closestIn({ x: i * METRE - HALF, y: j * METRE - HALF, w: METRE, h: METRE }, { x, y }); if ((p.x - x) ** 2 + (p.y - y) ** 2 < r * r) return false; }
    return true;
  }
  pushOut(e: Place, r: number) {
    const most = HALF + EDGE - r; e.x = Math.max(-most, Math.min(most, e.x)); e.y = Math.max(-most, Math.min(most, e.y));
    for (let j = cell(e.y - r), to = cell(e.y + r); j <= to; j++) for (let i = cell(e.x - r), end = cell(e.x + r); i <= end; i++) {
      if (!within(i) || !within(j) || !(this.cells[j * N + i]! & WALL)) continue; const left = i * METRE - HALF, top = j * METRE - HALF, cx = Math.max(left, Math.min(left + METRE, e.x)), cy = Math.max(top, Math.min(top + METRE, e.y)), dx = e.x - cx, dy = e.y - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= r) continue; if (d > 0) { e.x = cx + (dx / d) * r; e.y = cy + (dy / d) * r; continue; }
      // Its middle is inside: out by the closest side that leads somewhere.
      const ways = [[e.x - left, i - 1, j, left - r, e.y], [left + METRE - e.x, i + 1, j, left + METRE + r, e.y], [e.y - top, i, j - 1, e.x, top - r], [top + METRE - e.y, i, j + 1, e.x, top + METRE + r]] as const; let best = Infinity, x = e.x, y = e.y;
      for (const [far, a, b, u, v] of ways) { const k = far + (within(a) && within(b) && this.cells[b * N + a]! & WALL ? 1000 : 0); if (k < best) { best = k; x = u; y = v; } } e.x = x; e.y = y;
    }
  }
  /** Cell by cell, up to the first one that stops it. */
  cast(x: number, y: number, a: number, max: number) {
    const dx = Math.cos(a), dy = Math.sin(a), sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1; let i = cell(x), j = cell(y), at = 0;
    const stepX = Math.abs(METRE / dx), stepY = Math.abs(METRE / dy); let tx = dx ? ((i + (dx > 0 ? 1 : 0)) * METRE - HALF - x) / dx : Infinity, ty = dy ? ((j + (dy > 0 ? 1 : 0)) * METRE - HALF - y) / dy : Infinity;
    while (at < max) { if (within(i) && within(j) && this.cells[j * N + i]! & WALL) return at; if (tx < ty) { at = tx; tx += stepX; i += sx; } else { at = ty; ty += stepY; j += sy; } }
    return max;
  }
  sees(a: Place, b: Place) { const d = apart(a, b); return this.cast(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), d) >= d - 1; }
}

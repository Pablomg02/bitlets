/**
 * The island. Generated from a fixed seed, so the server and every client build exactly the same one and it never travels over the
 * network. Changing the order of random calls here moves things around: bump PROTOCOL if you do.
 */
import { MARKET, RINGS, type MachineId, type RingId, type VehicleId, type ZoneId } from './content.ts';
import { Rng, TAU, clamp } from './math.ts';

/** World units in one metre. */
export const METRE = 40;
/** Size of a zone tile; the island is a grid of them. */
export const TILE_W = 2000;
export const TILE_H = 1400;
export const TILES_X = 8;
export const TILES_Y = 8;
export const WORLD_W = TILE_W * TILES_X;
export const WORLD_H = TILE_H * TILES_Y;

/**
 * B forest, O autumn, C farm, L lakes, R ruins, X the Firewall's home, A node, P motherboard, G power supply.
 *
 * They go in rings: see `ringOf`. The zones say how far in one is: green by the sea, orange with villages further in and violet in the middle. Farms and lakes are only on the coast, and ruins
 * only in the middle. Villages need a road through their tile, and lakes one without a road from top to bottom.
 */
export const TILE_MAP = ['BCLCCLCB', 'CBABGOCC', 'COORRBAB', 'CPRRGROC', 'LBRXRRBL', 'BAORROGC', 'CBAOABCB', 'BCCLCLCB'] as const;
export type TileCode = 'B' | 'O' | 'C' | 'L' | 'R' | 'X' | 'A' | 'P' | 'G';
const ZONE_OF: Record<TileCode, ZoneId> = {
  B: 'forest', O: 'autumn', C: 'farm', L: 'lakes', R: 'ruins', X: 'firewall', A: 'node', P: 'motherboard', G: 'power',
};

/** Where the name of each zone goes on a map. */
export const PLACES: [Exclude<ZoneId, 'sea'>, number, number][] = [['forest', 11000, 3420], ['ruins', 7000, 3450], ['autumn', 4500, 3420], ['node', 5000, 9500], ['farm', 1150, 3650], ['firewall', 6950, 6300], ['power', 9250, 5480], ['motherboard', 3150, 5400], ['lakes', 14950, 6780]];

/** How wide and how deep a machine is. */
export const MACHINE_SIZE = [64, 40] as const;
export const ROAD_X = 620;
export const ROAD_Y = 640;
export const ROAD_W = 140;
/**
 * The square in the middle, where its two roads cross: the workshop stands right there, with machines around it and the black market on the roads that leave it. `r` is how far it goes, `corner` how far from
 * the middle its machines are and `stalls` how far along each road the market opens. What is most worth having is close together, so that it is easy to find and hard to use in peace.
 */
export const SQUARE = { x: 4 * TILE_W + ROAD_X + ROAD_W / 2, y: 3 * TILE_H + ROAD_Y + ROAD_W / 2, r: 400, corner: [205, 145], stalls: 950 } as const;
export type Rect = readonly [x: number, y: number, w: number, h: number];
export type Circle = readonly [x: number, y: number, r: number];
/** Rows and columns of tiles with a road from shore to shore: one goes round the island through the villages, and two cross in the middle. */
export const ROAD_ROWS = [1, 3, 6] as const, ROAD_COLUMNS = [1, 4, 6] as const;
export const ROADS: readonly Rect[] = [
  ...ROAD_ROWS.map((j) => [0, j * TILE_H + ROAD_Y, WORLD_W, ROAD_W] as const),
  ...ROAD_COLUMNS.map((i) => [i * TILE_W + ROAD_X, 0, ROAD_W, WORLD_H] as const),
];

export interface House { x: number; y: number; w: number; h: number; height: number; tone: number }
export interface Car { x: number; y: number; vertical: boolean; tone: number }
/** Kinds: 0 mint, 1 pine, 2 coral, 3 peach, 4 light green. */
export interface Tree { x: number; y: number; r: number; kind: number }
export interface Pond { x: number; y: number; a: number; b: number }
export interface Lamp { x: number; y: number; vertical: boolean; side: 1 | -1 }
export interface Machine { x: number; y: number; kind: MachineId }

export const onRoad = (x: number, y: number, margin = 0) =>
  ROADS.some((r) => x > r[0] - margin && x < r[0] + r[2] + margin && y > r[1] - margin && y < r[1] + r[3] + margin);

export function tileAt(x: number, y: number): TileCode {
  const row = TILE_MAP[clamp(Math.floor(y / TILE_H), 0, TILES_Y - 1)]!;
  return row[clamp(Math.floor(x / TILE_W), 0, TILES_X - 1)] as TileCode;
}
/** The ring of a tile, by how many tiles away from the middle of the island it is. */
export function ringOf(i: number, j: number): RingId { const far = Math.hypot(i - (TILES_X - 1) / 2, j - (TILES_Y - 1) / 2); return far < 2 ? 'middle' : far < 3.2 ? 'inland' : 'coast'; }
/** How far a place is from the middle of the island, measured as `ringOf` does with tiles. */
export const farIn = (x: number, y: number) => Math.hypot(x / TILE_W - TILES_X / 2, y / TILE_H - TILES_Y / 2);
/** The ring a place is in: how dangerous it is, and how good what there is. */
export const ringAt = (x: number, y: number): RingId => ringOf(clamp(Math.floor(x / TILE_W), 0, TILES_X - 1), clamp(Math.floor(y / TILE_H), 0, TILES_Y - 1));
/** The tiles of each one, as their column and row. */
export const RING_TILES = Object.fromEntries(RINGS.map((ring) => [ring, TILE_MAP.flatMap((row, j) => [...row].flatMap((_, i) => (ringOf(i, j) === ring ? [[i, j] as const] : [])))])) as unknown as Record<RingId, readonly (readonly [number, number])[]>;
export const zoneAt = (x: number, y: number): ZoneId => (coast(x, y) < 0 ? 'sea' : ZONE_OF[tileAt(x, y)]);

/** Distance to the shore: positive on land, negative at sea. */
export function coast(x: number, y: number): number {
  const corner = 2300;
  const qx = Math.abs(x - WORLD_W / 2) - (WORLD_W / 2 - corner);
  const qy = Math.abs(y - WORLD_H / 2) - (WORLD_H / 2 - corner);
  const inside = corner - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
  return inside - 270 - 170 * Math.sin(x * 0.0021 + 1.3) * Math.sin(y * 0.0026 + 0.4) - 90 * Math.sin(x * 0.0057 + y * 0.0043);
}

const CELL = 200;
const COLS = Math.ceil(WORLD_W / CELL);
const ROWS = Math.ceil(WORLD_H / CELL);
const col = (x: number) => clamp(Math.floor(x / CELL), 0, COLS - 1);
const row = (y: number) => clamp(Math.floor(y / CELL), 0, ROWS - 1);

/** Buckets shapes by area so collision checks only look at what is close. */
class Grid<T> {
  private cells: (T[] | undefined)[] = new Array(COLS * ROWS);
  add(item: T, x: number, y: number, w: number, h: number) {
    const x0 = col(x), x1 = col(x + w), y0 = row(y), y1 = row(y + h);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) (this.cells[j * COLS + i] ??= []).push(item);
  }
  at(x: number, y: number) { return this.cells[row(y) * COLS + col(x)]; }
  /** Calls `f` for each shape near the area. Stops, and returns false, as soon as `f` returns false. */
  near(x: number, y: number, r: number, f: (item: T) => boolean | void): boolean {
    const left = x - r, top = y - r, x0 = col(left), x1 = col(left + 2 * r), y0 = row(top), y1 = row(top + 2 * r);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const cell = this.cells[j * COLS + i]; if (cell) for (const item of cell) if (f(item) === false) return false;
    }
    return true;
  }
}

/** Side of the squares of ground remembered as open, and the biggest circle they answer for: nobody who moves is wider. */
const PLOT = 50, OPEN_RADIUS = 34;
const PLOTS_X = WORLD_W / PLOT, PLOTS_Y = WORLD_H / PLOT;
const OPEN = 1, WALL = 2, ROUND = 4, SHORE = 8, ALL = WALL | ROUND | SHORE;

export class World {
  readonly houses: House[] = [];
  readonly crates: Circle[] = [];
  readonly cars: Car[] = [];
  readonly trees: Tree[] = [];
  readonly bushes: Circle[] = [];
  readonly ponds: Pond[] = [];
  readonly fields: Rect[] = [];
  readonly rocks: Circle[] = [];
  readonly crystals: Circle[] = [];
  readonly walls: Rect[] = [];
  readonly machines: Machine[] = [];
  /** Where the black market may open: see MARKET. */
  readonly stalls: (readonly [number, number])[] = [];
  readonly lamps: Lamp[] = [];
  readonly benches: (readonly [number, number])[] = [];
  readonly vehicles: { x: number; y: number; kind: VehicleId }[] = [];
  private rects = new Grid<Rect>();
  private circles = new Grid<Circle>();

  /** One byte per plot. Zero until first visited, then what has to be checked. Missing while the island is being built. */
  private plots: Uint8Array | null = null;

  constructor() { this.generate(new Rng(77)); this.plots = new Uint8Array(PLOTS_X * PLOTS_Y); }

  /** Most of the island is open. Even near a tree there is usually no wall or sea to look for. */
  private obstacles(x: number, y: number, r: number): number {
    if (!this.plots || r > OPEN_RADIUS || !(x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H)) return ALL;
    const i = Math.floor(y / PLOT) * PLOTS_X + Math.floor(x / PLOT);
    return this.plots[i] || (this.plots[i] = this.survey(i));
  }
  /** Open means that the circle fits on any point of the plot, not only in the middle. `coast` never changes faster than 2.1 per unit. */
  private survey(i: number) {
    const x = ((i % PLOTS_X) + 0.5) * PLOT, y = (Math.floor(i / PLOTS_X) + 0.5) * PLOT, corner = PLOT * Math.SQRT1_2 + 0.01;
    const r = OPEN_RADIUS + corner;
    const checks = (coast(x, y) < OPEN_RADIUS + corner * 2.1 ? SHORE : 0) | (this.awayFromWalls(x, y, r) ? 0 : WALL) | (this.awayFromRounds(x, y, r) ? 0 : ROUND);
    return checks || OPEN;
  }

  inPond(x: number, y: number, k = 1): boolean {
    return this.ponds.some((p) => ((x - p.x) / p.a) ** 2 + ((y - p.y) / p.b) ** 2 < k);
  }

  /** Whether a circle fits without touching anything solid or the sea. */
  free(x: number, y: number, r: number): boolean {
    const checks = this.obstacles(x, y, r);
    return (!(checks & SHORE) || coast(x, y) >= r) && (!(checks & WALL) || this.awayFromWalls(x, y, r)) && (!(checks & ROUND) || this.awayFromRounds(x, y, r));
  }
  private awayFromWalls(x: number, y: number, r: number) {
    return this.rects.near(x, y, r, (s) => {
      const dx = x - clamp(x, s[0], s[0] + s[2]), dy = y - clamp(y, s[1], s[1] + s[3]);
      return dx * dx + dy * dy >= r * r;
    });
  }
  private awayFromRounds(x: number, y: number, r: number) {
    // Each circle is in every cell it covers.
    return this.circles.near(x, y, r, (c) => {
      const dx = x - c[0], dy = y - c[1], reach = r + c[2];
      return Math.abs(dx) >= reach || Math.abs(dy) >= reach || Math.hypot(dx, dy) >= reach;
    });
  }

  /** Moves a circle out of whatever it is touching. */
  pushOut(e: { x: number; y: number }, r: number): void {
    const { x, y } = e, checks = this.obstacles(x, y, r); if (checks === OPEN) return;
    if (checks & WALL) this.rects.near(x, y, r, (s) => {
      const cx = clamp(e.x, s[0], s[0] + s[2]), cy = clamp(e.y, s[1], s[1] + s[3]);
      const dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy);
      if (d === 0) {
        const left = e.x - s[0], right = s[0] + s[2] - e.x, up = e.y - s[1], down = s[1] + s[3] - e.y;
        const m = Math.min(left, right, up, down);
        if (m === left) e.x = s[0] - r;
        else if (m === right) e.x = s[0] + s[2] + r;
        else if (m === up) e.y = s[1] - r;
        else e.y = s[1] + s[3] + r;
      } else if (d < r) { e.x = cx + (dx / d) * r; e.y = cy + (dy / d) * r; }
    });
    // A push can take it out of the original plot. Check everything that comes after it then.
    if ((checks & ROUND) || e.x !== x || e.y !== y) this.circles.near(e.x, e.y, r + 60, (c) => {
      const dx = e.x - c[0], dy = e.y - c[1], reach = r + c[2]; if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) return;
      const d = Math.hypot(dx, dy) || 1;
      if (d < reach) { e.x = c[0] + (dx / d) * reach; e.y = c[1] + (dy / d) * reach; }
    });
    if (!(checks & SHORE) && e.x === x && e.y === y) return;
    const shore = coast(e.x, e.y);
    if (shore < r - 10) {
      const gx = coast(e.x + 8, e.y) - coast(e.x - 8, e.y), gy = coast(e.x, e.y + 8) - coast(e.x, e.y - 8);
      const g = Math.hypot(gx, gy) || 1, k = r - 10 - shore;
      e.x += (gx / g) * k; e.y += (gy / g) * k;
    }
  }

  insideWall(x: number, y: number): boolean {
    const cell = this.rects.at(x, y);
    if (cell) for (const s of cell) if (x > s[0] && x < s[0] + s[2] && y > s[1] && y < s[1] + s[3]) return true;
    return false;
  }

  /** Distance along a ray until the first wall, or `max`. */
  cast(x: number, y: number, a: number, max: number): number {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = max;
    const half = (Math.max(Math.abs(dx), Math.abs(dy)) * max) / 2 + 2;
    this.rects.near(x + (dx * max) / 2, y + (dy * max) / 2, half, (s) => {
      let t0 = 0, t1 = best;
      for (let axis = 0; axis < 2; axis++) {
        const o = axis ? y : x, d = axis ? dy : dx, lo = s[axis]!, hi = lo + s[axis + 2]!;
        if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return; continue; }
        const a0 = (lo - o) / d, a1 = (hi - o) / d;
        t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1));
        if (t0 > t1) return;
      }
      if (t0 < best) best = t0;
    });
    return best;
  }

  sees(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return this.cast(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), d) >= d - 1;
  }

  /* ---------- Generation ---------- */
  private solid(x: number, y: number, w: number, h: number) { this.rects.add([x, y, w, h], x, y, w, h); }
  private round(x: number, y: number, r: number) { this.circles.add([x, y, r], x - r, y - r, r * 2, r * 2); }

  private generate(rng: Rng) {
    const r = rng.next, pick = <T>(l: readonly T[]) => rng.pick(l);
    const house = (x: number, y: number, w: number, h: number, height: number, tone: number) => {
      this.houses.push({ x, y, w, h, height, tone }); this.solid(x, y, w, h);
    };
    const crate = (x: number, y: number, s = 46) => { this.crates.push([x, y, s]); this.solid(x, y, s, s); };
    const car = (x: number, y: number, vertical: boolean, tone: number) => {
      this.cars.push({ x, y, vertical, tone });
      if (vertical) this.solid(x - 25, y - 48, 50, 96); else this.solid(x - 48, y - 25, 96, 50);
    };
    const tree = (x: number, y: number, radius: number, kind: number) => { this.trees.push({ x, y, r: radius, kind }); this.round(x, y, 11); };
    const rock = (x: number, y: number, radius: number) => { this.rocks.push([x, y, radius]); this.round(x, y, radius * 0.82); };
    const crystal = (x: number, y: number, radius: number) => { this.crystals.push([x, y, radius]); this.round(x, y, radius * 0.7); };
    const wall = (x: number, y: number, w: number, h: number) => { this.walls.push([x, y, w, h]); this.solid(x, y, w, h); };
    const machine = (x: number, y: number, kind: MachineId) => { this.machines.push({ x, y, kind }); this.solid(x - MACHINE_SIZE[0] / 2, y - MACHINE_SIZE[1] / 2, ...MACHINE_SIZE); };
    const vehicle = (x: number, y: number, kind: VehicleId) => void this.vehicles.push({ x, y, kind });
    const bush = (x: number, y: number, radius: number) => void this.bushes.push([x, y, radius]);

    /** Finds an empty spot inside a tile, away from roads, water and fields. */
    const hole = (tx: number, ty: number, radius: number, margin = 40, road = 40): [number, number] | null => {
      for (let i = 0; i < 60; i++) {
        const x = tx + 60 + r() * (TILE_W - 120), y = ty + 60 + r() * (TILE_H - 120);
        if (onRoad(x, y, road + radius) || this.inPond(x, y, 1.25) || !this.free(x, y, radius + margin)) continue;
        if (this.fields.some((f) => x > f[0] - 30 && x < f[0] + f[2] + 30 && y > f[1] - 30 && y < f[1] + f[3] + 30)) continue;
        return [x, y];
      }
      return null;
    };
    const many = (n: number, tx: number, ty: number, radius: number, f: (x: number, y: number, i: number) => void, margin?: number, road?: number) => {
      for (let i = 0; i < n; i++) { const p = hole(tx, ty, radius, margin, road); if (p) f(p[0], p[1], i); }
    };

    for (let j = 0; j < TILES_Y; j++) for (let i = 0; i < TILES_X; i++) {
      const code = TILE_MAP[j]![i] as TileCode, tx = i * TILE_W, ty = j * TILE_H;
      if (code === 'P') this.motherboard(tx, ty, { house, crate, car, tree, machine, vehicle, bush });
      if (code === 'A') {
        const lots = [[330, 330], [980, 300], [1420, 330], [1740, 320], [330, 1080], [1060, 1100], [1500, 1080]] as const;
        let n = 0;
        for (const [x, y] of lots) if (r() > 0.22 && n < 5 && coast(tx + x, ty + y) > 190) {
          const w = 170 + r() * 100, h = 130 + r() * 50;
          house(tx + x - w / 2, ty + y - h / 2, w, h, 90 + r() * 60, Math.floor(r() * 5)); n++;
        }
        machine(tx + 860, ty + 590, r() > 0.5 ? 'patches' : 'hardware'); vehicle(tx + 950, ty + 612, 'scooter');
        if (r() > 0.4) {
          const f: Rect = [tx + 1350, ty + 1240, 300, 110];
          if (this.free(f[0] + 150, f[1] + 55, 100) && coast(f[0] + 150, f[1] + 55) > 220) this.fields.push(f);
        }
        many(4, tx, ty, 24, (x, y) => crate(x - 23, y - 23));
        many(12, tx, ty, 24, (x, y, k) => tree(x, y, 34 + r() * 14, k % 3 === 0 ? 1 : pick([0, 2, 3, 4])));
        many(5, tx, ty, 30, (x, y) => bush(x, y, 36 + r() * 12));
        for (let k = 0; k < 2; k++) { const p = hole(tx, ty, 30); if (p) this.benches.push(p); }
      }
      if (code === 'G' && ringOf(i, j) === 'middle') {
        const { x, y, r: size, corner: [a, b] } = SQUARE, away = (px: number, py: number) => Math.hypot(px - x, py - y) > size;
        house(tx + 1080, ty + 130, 360, 190, 100, 3); house(tx + 1560, ty + 200, 260, 240, 150, 1);
        machine(x, y, 'upgrades'); for (const q of [-1, 1]) { machine(x + q * a, y - b, q < 0 ? 'patches' : 'hardware'); machine(x + q * a, y + b + 10, q < 0 ? 'hardware' : 'patches'); }
        vehicle(x + 360, y - 88, 'scooter'); vehicle(x + 405, y - 88, 'scooter'); vehicle(x - 380, y - 88, 'moto');
        // Something to hide behind at each corner, for whoever comes and for whoever waits.
        for (const q of [-1, 1]) for (const k of [0, 1]) { crate(x + q * 330 - 23, y + 130 + k * 48); crate(x + q * (300 + k * 48) - 23, y - 250); }
        for (let p = 0; p < 3; p++) for (let q = 0; q < 3 - p; q++) crate(tx + 1500 + q * 48, ty + 960 + p * 48);
        car(tx + 1360, ty + 520, false, 0); car(tx + 340, ty + 1180, false, 3);
        many(12, tx, ty, 24, (px, py, k) => { if (away(px, py)) tree(px, py, 32 + r() * 12, k % 2 ? 1 : 3); });
        many(5, tx, ty, 24, (px, py) => { if (away(px, py)) crate(px - 23, py - 23); });
      } else if (code === 'G') {
        house(tx + 880, ty + 180, 360, 190, 100, 3); house(tx + 1500, ty + 200, 260, 240, 150, 1);
        machine(tx + 930, ty + 585, j < TILES_Y / 2 ? 'patches' : 'hardware');
        vehicle(tx + 860, ty + 622, 'scooter'); vehicle(tx + 905, ty + 622, 'scooter'); vehicle(tx + 1150, ty + 622, 'moto');
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3 - a; b++) crate(tx + 1500 + b * 48, ty + 960 + a * 48);
        for (let a = 0; a < 4; a++) crate(tx + 220 + a * 48, ty + 300);
        car(tx + 1360, ty + 520, false, 0); car(tx + 1000, ty + 980, true, 2); car(tx + 340, ty + 1040, false, 3);
        many(9, tx, ty, 24, (x, y, k) => tree(x, y, 32 + r() * 12, k % 2 ? 1 : 3));
        many(5, tx, ty, 24, (x, y) => crate(x - 23, y - 23));
      }
      if (code === 'L') {
        const a = 560 + r() * 160, b = 330 + r() * 90, crossed = onRoad(tx + 1000, ty + 700);
        // Away from the sea, which would show through its bank.
        const pond = (p: Pond) => { while (Array.from({ length: 16 }, (_, k) => (k / 16) * TAU).some((q) => coast(p.x + Math.cos(q) * p.a, p.y + Math.sin(q) * p.b) < 170)) { p.x += (WORLD_W / 2 - p.x) * 0.01; p.y += (WORLD_H / 2 - p.y) * 0.01; p.a *= 0.98; p.b *= 0.98; } this.ponds.push(p); };
        pond({ x: tx + 1000 + (i % 2 ? -60 : 120), y: ty + (crossed ? 1110 : 700), a: crossed ? 520 : a, b: crossed ? 220 : b });
        if (crossed) pond({ x: tx + 1000, y: ty + 300, a: 560, b: 230 });
        many(20, tx, ty, 24, (x, y, k) => tree(x, y, 36 + r() * 16, k % 3 ? 1 : pick([0, 4])));
        many(8, tx, ty, 34, (x, y) => bush(x, y, 38 + r() * 14));
        many(7, tx, ty, 26, (x, y) => rock(x, y, 14 + r() * 16));
        many(3, tx, ty, 40, (x, y) => void this.benches.push([x, y]));
      }
      if (code === 'C') {
        for (let k = 0; k < 3; k++) { const p = hole(tx, ty, 170, 10, 30); if (p) this.fields.push([p[0] - 160, p[1] - 110, 320, 220]); }
        if (r() > 0.45) { const p = hole(tx, ty, 150, 10); if (p) house(p[0] - 125, p[1] - 80, 250, 160, 115, 4); }
        many(10, tx, ty, 24, (x, y, k) => tree(x, y, 34 + r() * 14, k % 4 ? pick([0, 4, 3]) : 1));
        many(4, tx, ty, 26, (x, y) => crate(x - 23, y - 23));
        many(6, tx, ty, 34, (x, y) => bush(x, y, 34 + r() * 14));
      }
      if (code === 'B') {
        many(56, tx, ty, 18, (x, y, k) => tree(x, y, 36 + r() * 22, k % 4 ? 1 : pick([0, 4])));
        many(10, tx, ty, 34, (x, y) => bush(x, y, 38 + r() * 16));
        many(7, tx, ty, 28, (x, y) => rock(x, y, 14 + r() * 18));
        if (r() > 0.5) { const p = hole(tx, ty, 90, 10); if (p) house(p[0] - 70, p[1] - 55, 140, 110, 80, 4); }
      }
      if (code === 'O') {
        many(42, tx, ty, 20, (x, y, k) => tree(x, y, 36 + r() * 20, k % 6 ? pick([2, 3]) : 1));
        many(8, tx, ty, 34, (x, y) => bush(x, y, 36 + r() * 14));
        many(6, tx, ty, 28, (x, y) => rock(x, y, 12 + r() * 16));
      }
      if (code === 'R' || code === 'X') {
        const cx = tx + 1000, cy = ty + 700;
        if (code === 'X') for (let k = 0; k < 14; k++) {
          const a = (k / 14) * TAU;
          if (k % 7 === 3) continue;
          if (k % 2) crystal(cx + Math.cos(a) * 470, cy + Math.sin(a) * 420, 34 + r() * 18);
          else wall(cx + Math.cos(a) * 480 - 40, cy + Math.sin(a) * 430 - 16, 80 + r() * 40, 32);
        }
        const clear = (x: number, y: number) => code !== 'X' || Math.hypot(x - cx, y - cy) > 560;
        // What is left of some houses: a corner and a loose piece, open enough to walk through and to be seen inside.
        many(4, tx, ty, 95, (x, y) => {
          if (!clear(x, y)) return;
          const w = 130 + r() * 50, d = 110 + r() * 40, left = r() > 0.5, up = r() > 0.3, x0 = x - w / 2, y0 = y - d / 2;
          wall(x0, up ? y0 : y0 + d - 26, w, 26); wall(left ? x0 : x0 + w - 26, up ? y0 + 28 : y0, 26, d - 28); if (r() > 0.4) wall(left ? x0 + w - 26 : x0, up ? y0 + d - 40 : y0, 26, 40);
          crystal(x + (left ? 1 : -1) * (w * 0.1), y + (up ? 1 : -1) * 8, 14 + r() * 10);
        }, 50);
        many(12, tx, ty, 40, (x, y) => { if (clear(x, y)) rock(x, y, 20 + r() * 26); });
        many(12, tx, ty, 40, (x, y) => { if (clear(x, y)) crystal(x, y, 22 + r() * 26); });
        many(5, tx, ty, 60, (x, y) => { if (clear(x, y)) { if (r() > 0.5) wall(x - 50, y - 15, 100, 30); else wall(x - 15, y - 50, 30, 100); } });
        many(9, tx, ty, 24, (x, y, k) => { if (clear(x, y)) tree(x, y, 32 + r() * 14, k % 2 ? 1 : 2); });
      }
    }

    for (const [rx, ry, rw, rh] of ROADS) {
      const across = rw > rh, n = Math.floor((across ? rw : rh) / 260);
      for (let k = 0; k < n; k++) {
        const far = k % 2 === 1;
        const x = across ? rx + 120 + k * 260 : rx + (far ? -16 : rw + 16), y = across ? ry + (far ? -16 : rh + 16) : ry + 120 + k * 260;
        if (!onRoad(x, y, 6) && coast(x, y) > 60 && ('PAG'.includes(tileAt(x, y)) || k % 3 === 0)) this.lamps.push({ x, y, vertical: !across, side: far ? 1 : -1 });
      }
    }
    // Last, so that they move nothing else: one on each road out of the square, in the closest place to it with room around.
    const beside = ROAD_W / 2 + 110;
    for (let k = 0; k < MARKET.stalls; k++) {
      const a = (k / MARKET.stalls) * TAU, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), x = SQUARE.x + ca * SQUARE.stalls + (ca ? 0 : beside), y = SQUARE.y + sa * SQUARE.stalls - (sa ? 0 : beside);
      for (let n = 0; ; n++) {
        const d = 14 * Math.sqrt(n), px = x + Math.cos(n * 2.4) * d, py = y + Math.sin(n * 2.4) * d; if (onRoad(px, py, 60) || this.inPond(px, py, 1.25) || !this.free(px, py, 85)) continue;
        this.stalls.push([px, py]); this.solid(px - MACHINE_SIZE[0] / 2, py - MACHINE_SIZE[1] / 2, ...MACHINE_SIZE); break;
      }
    }
    // One where each road gets to the coast, for whoever lands far from everything.
    for (const j of ROAD_ROWS) for (const x of [900, WORLD_W - 900]) vehicle(x, j * TILE_H + (x < TILE_W ? 612 : 800), 'scooter');
    for (const i of ROAD_COLUMNS) for (const y of [900, WORLD_H - 900]) vehicle(i * TILE_W + (y < TILE_H ? 780 : 600), y, 'scooter');
  }

  /** The hand-made town. */
  private motherboard(tx: number, ty: number, put: {
    house: (x: number, y: number, w: number, h: number, height: number, tone: number) => void; crate: (x: number, y: number) => void;
    car: (x: number, y: number, vertical: boolean, tone: number) => void; tree: (x: number, y: number, r: number, kind: number) => void;
    machine: (x: number, y: number, kind: MachineId) => void; vehicle: (x: number, y: number, kind: VehicleId) => void; bush: (x: number, y: number, r: number) => void;
  }) {
    for (const [x, y, w, h, height, tone] of [
      [60, 80, 230, 150, 110, 0], [360, 70, 180, 210, 150, 1], [60, 350, 210, 150, 90, 2], [860, 80, 250, 150, 130, 3], [1210, 70, 190, 230, 160, 0],
      [1520, 90, 300, 160, 110, 1], [870, 370, 210, 150, 100, 2], [1560, 400, 270, 130, 120, 3], [100, 1100, 250, 170, 110, 4],
    ] as const) put.house(tx + x, ty + y, w, h, height, tone);
    for (const [x, y] of [[430, 390], [476, 390], [430, 436], [1170, 430], [1262, 480], [1308, 480], [470, 890], [900, 890], [946, 890], [1190, 880], [440, 1000]] as const) put.crate(tx + x, ty + y);
    for (const [x, y, v, tone] of [[660, 250, 1, 0], [722, 1020, 1, 1], [1000, 680, 0, 2], [1480, 742, 0, 3], [280, 742, 0, 1]] as const) put.car(tx + x, ty + y, v === 1, tone);
    this.ponds.push({ x: 1390 + tx, y: 1100 + ty, a: 210, b: 115 });
    this.fields.push([400 + tx, 1110 + ty, 170, 200]);
    ([
      [320, 560, 38], [566, 350, 34], [1460, 540, 36], [1910, 320, 40], [1905, 575, 36], [860, 1010, 42], [980, 1270, 46], [1120, 990, 40], [1190, 1310, 38], [1700, 940, 44],
      [1830, 1100, 48], [1740, 1290, 42], [1560, 1320, 38], [1560, 880, 36], [1910, 880, 40], [1330, 890, 38], [60, 890, 40], [220, 950, 36], [540, 1060, 38], [430, 1360, 38],
      [50, 1340, 44], [840, 1330, 40],
    ] as const).forEach(([x, y, radius], k) => put.tree(tx + x, ty + y, radius, k % 3 === 1 ? 1 : [0, 2, 3, 4][k % 4]!));
    for (const [x, y, radius] of [[1010, 1120, 46], [1066, 1150, 40], [1660, 1160, 44], [500, 560, 38], [1480, 420, 36], [330, 900, 40], [1850, 960, 40], [1130, 290, 34]] as const) put.bush(tx + x, ty + y, radius);
    put.machine(tx + 1330, ty + 585, 'hardware');
    for (const [x, y] of [[1160, 1170], [1250, 960], [1640, 1050]] as const) this.benches.push([tx + x, ty + y]);
    put.vehicle(tx + 830, ty + 625, 'scooter'); put.vehicle(tx + 870, ty + 625, 'scooter'); put.vehicle(tx + 560, ty + 800, 'moto');
  }
}

/** What a simulation asks of the ground that it happens on. The island is one, and anything else that answers the same can take its place. */
export type Ground = Pick<World, 'free' | 'pushOut' | 'insideWall' | 'cast' | 'sees' | 'inPond' | 'machines' | 'stalls' | 'vehicles'>;
let shared: World | undefined;
/** The island is immutable, so everybody uses the same instance. */
export const getWorld = (): World => (shared ??= new World());

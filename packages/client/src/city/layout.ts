/** Where everything of the city stands, as plain numbers. Three terraces on a hillside, one above another, and the sea in front of the lowest. Each plot is as `plot/layout.ts` says, around its own middle. */
import { CITY, SEATS, placeInCity } from '@bitlets/shared';
import { HALF, into, topOf, type Ray } from '../plot/layout.ts';

/** From one plot to the next, how much higher each terrace is and how much further back. With these, a tower never hides the house behind it, seen from afar. */
export const GAP = HALF * 2 + 96, STEP = 480, DEEP = 990;
/** Each terrace is a bit to one side of the one below, so that no house has another right in front. In plots. */
const ASIDE = [-0.25, -0.25, 0.25] as const;
/** The end of a terrace on each side, also in plots. The lowest one goes on to the lighthouse. */
const ENDS = [[-2.62, 2.75], [-2.86, 2.44], [-2.44, 2.92]] as const;

export interface Terrace { row: number; count: number; y: number; z: number; /** The middle of the first plot and of the last one. */ first: number; last: number; left: number; right: number }
export const TERRACES: readonly Terrace[] = CITY.rows.map((count, row) => { const first = (ASIDE[row]! - (count - 1) / 2) * GAP; return { row, count, y: row * STEP, z: -row * DEEP, first, last: first + (count - 1) * GAP, left: ENDS[row]![0] * GAP, right: ENDS[row]![1] * GAP }; });
export interface Site { seat: number; row: number; place: number; x: number; y: number; z: number }
export const SITES: readonly Site[] = Array.from({ length: SEATS }, (_, seat) => { const { row, place } = placeInCity(seat), o = TERRACES[row]!; return { seat, row, place, x: o.first + place * GAP, y: o.y, z: o.z }; });
/** What there is in front of each plot, from it: where one walks, the road, the other side and the edge of the terrace. */
export const FRONT = { walk: HALF + 32, road: HALF + 98, far: HALF + 164, edge: HALF + 186 } as const;
export const SEA = -150;
/** The cape with the lighthouse. */
export const LIGHTHOUSE = { x: 2.42 * GAP, z: 40 } as const;
/** Street lamps stand between two plots, and at both ends. */
export const lampsOf = ({ first, last }: Terrace) => { const l: number[] = []; for (let x = first - GAP / 2; x <= last + GAP / 2 + 1; x += GAP) l.push(x); return l; };

export const seatAt = (row: number, place: number) => SITES.findIndex((s) => s.row === row && s.place === place);
/** The plot of a terrace that is closest to a place along it. */
export function nearest(row: number, x: number): Site { const { count, first } = TERRACES[row]!; return SITES[seatAt(row, Math.min(count - 1, Math.max(0, Math.round((x - first) / GAP))))]!; }
/** The one next to it in a direction, as somebody who looks at the hill would say. Null at the end. */
export function beside(seat: number, dx: number, dy: number): number | null {
  const { row, place, x } = SITES[seat]!; if (dy) return TERRACES[row + dy] ? nearest(row + dy, x).seat : null; const to = seatAt(row, place + dx); return to < 0 ? null : to;
}
/** The house that a ray goes into, or the garden if there is none. `tops` is how high each house is. */
export function picked(ray: Ray, houses: readonly number[]): number | null {
  let best: number | null = null, near = Infinity;
  for (const { seat, x, y, z } of SITES) for (const [h, w, d, back] of [[topOf(houses[seat]!), 330, 220, -HALF + 150], [30, HALF * 2, HALF * 2, 0]] as const) { const k = into(ray, { x, y, z: z + back, w, h, d }); if (k !== null && k < near) { near = k; best = seat; } }
  return best;
}

/** Where to buy and where to improve a weapon: what the picture says about each place, whether it is in sight or not. Nothing here draws. */
import { MARKET, SHELVES, WEAPONS, costOf, getWorld, isBase, nextFor, type ItemId, type MarketRow, type Self } from '@bitlets/shared';

export type PlaceKind = 'workshop' | 'market' | 'machine';
export interface Place { kind: PlaceKind; x: number; y: number; /** Whether what we carry pays for something there. */ worth: boolean; /** Only the black market: whether it is open, and the seconds until that changes. */ open?: boolean; left?: number }

/** Seconds before it opens from which the black market is worth walking to. */
const SOON = 30;
const FIRST_GUN = Math.min(...SHELVES.hardware.filter((id) => id in WEAPONS).map((id) => costOf(id as ItemId, 'machine')!));
type Carried = Pick<Self, 'tokens' | 'won' | 'weapon' | 'mk' | 'back'>;

/** The workshop, the black market if it is open or about to, and the closest machine: what arrows lead to. */
export function destinations(at: { x: number; y: number }, me: Carried, market: MarketRow | null, wares: readonly (keyof typeof MARKET.price)[]): Place[] {
  const { machines, stalls } = getWorld(), pays = Math.min(me.tokens, me.won), step = nextFor(me), out: Place[] = [], shop = machines.find((m) => m.kind === 'upgrades')!;
  out.push({ kind: 'workshop', x: shop.x, y: shop.y, worth: !!step && pays >= step.price });
  if (market) { const [n, open, left] = market, [x, y] = stalls[n]!; if (open ? wares.length : left <= SOON) out.push({ kind: 'market', x, y, worth: !!open && wares.some((w) => pays >= MARKET.price[w]), open: !!open, left }); }
  const far = (m: { x: number; y: number }) => Math.hypot(m.x - at.x, m.y - at.y), near = machines.filter((m) => m.kind !== 'upgrades').reduce((a, b) => (far(b) < far(a) ? b : a));
  out.push({ kind: 'machine', x: near.x, y: near.y, worth: isBase(me.weapon) && (!me.back || isBase(me.back.weapon)) && me.tokens >= FIRST_GUN });
  return out;
}

/** Arrows that point nearly the same way go one next to the other along an oval of these radii, in the order in which they come: angles, at least `gap` pixels apart. */
export function spread(angles: readonly number[], across: number, down: number, gap: number): number[] {
  const out: number[] = [], spot = (a: number) => [Math.cos(a) * across, Math.sin(a) * down] as const;
  for (const a of angles) {
    let best = a;
    // To one side and the other, each time a bit further.
    for (let i = 0; i < 80; i++) { best = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.06; const [x, y] = spot(best); if (out.every((o) => { const [p, q] = spot(o); return Math.hypot(p - x, q - y) >= gap; })) break; }
    out.push(best);
  }
  return out;
}

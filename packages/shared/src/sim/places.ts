/**
 * Where everything starts, and where it comes back. The island gets more dangerous, and worth more, from the sea inwards: each bug belongs to a ring and never moves to another one, and
 * everybody lands on the coast.
 */
import { BUGS, FRIENDS, LANDING, PACKS, RINGS, type BugId, type BugSpec, type RingId } from '../content.ts';
import { TAU } from '../math.ts';
import { RING_TILES, TILE_H, TILE_MAP, TILE_W, coast, ringAt, ringOf } from '../world.ts';
import { newBug } from './bugs.ts';
import type { Sim } from './sim.ts';
import type { Bit } from './types.ts';

type Spot = [number, number];
/** The first place that will do of so many tries. If there is none, the last one where one can stand; null if not even that. */
function find(sim: Sim, tries: number, r: number, at: () => Spot, will: (x: number, y: number, i: number) => boolean): Spot | null {
  let last: Spot | null = null;
  for (let i = 0; i < tries; i++) { const [x, y] = at(); if (!sim.world.free(x, y, r) || sim.world.inPond(x, y)) continue; last = [x, y]; if (will(x, y, i)) return last; }
  return last;
}
/** Anywhere in one of its tiles, all of them just as likely. */
const within = (sim: Sim, ring: RingId): Spot => { const [i, j] = sim.rng.pick(RING_TILES[ring]); return [(i + sim.rng.next()) * TILE_W, (j + sim.rng.next()) * TILE_H]; };

/**
 * As close as possible to the friend who is nearest to the sea, on the coast. It is still far from everybody else, and further from a friend in the middle of a fight, so nobody
 * drops into one.
 */
function besideFriend(sim: Sim, b: Bit): Spot | null {
  const { shore, alone, clear, far } = LANDING, { beside, away, fight, near, reach } = FRIENDS;
  const friend = sim.bits.filter((o) => o !== b && !o.gone && o.crew === b.crew).sort((o, q) => coast(o.x, o.y) - coast(q.x, q.y))[0]; if (!friend) return null;
  const { quarrel } = friend, from = quarrel?.with.kind === 'bit' && sim.time - quarrel.at < fight ? away : beside;
  // As when landing alone, it settles for less room before going far.
  for (const [most, tries] of [[near, 400], [reach, 2000]] as const) for (const room of alone.slice(0, 2)) for (let i = 0; i < tries; i++) {
    const d = from + (i / tries) ** 2 * most, a = sim.rng.range(0, TAU), x = friend.x + Math.cos(a) * d, y = friend.y + Math.sin(a) * d, sea = coast(x, y);
    if (sea < shore[0] || sea > shore[1] || ringAt(x, y) !== 'coast' || !sim.world.free(x, y, 30) || sim.world.inPond(x, y) || sim.bitsNear(x, y, room).some((o) => o !== b && !sim.sameTeam(o, b))) continue;
    if (!sim.bugsNear(x, y, clear).length && !sim.bugsNear(x, y, far).some((m) => m.gun || m.r > 30)) return [x, y];
  }
  return null;
}

/** Everybody arrives by the coast, close to the water: away from other bits, with a few small bugs in sight and what is dangerous far away. */
export function landing(sim: Sim, b: Bit): Spot {
  const spot = b.crew ? besideFriend(sim, b) : null; if (spot) return spot;
  const { shore, alone, clear, sight, few, far } = LANDING, TRIES = 200;
  const will = (x: number, y: number, i: number) => {
    const stage = Math.floor(i / TRIES), sea = coast(x, y); if (sea < shore[0] || sea > shore[1] || sim.bitsNear(x, y, alone[stage]!).length) return false;
    // Whatever shoots reaches further than the camera sees.
    return !sim.bugsNear(x, y, clear).length && !sim.bugsNear(x, y, far).some((m) => m.gun || m.r > 30) && (stage > 1 || sim.bugsNear(x, y, sight).length >= few);
  };
  // The coast has land in all of its tiles, so there is always somewhere.
  for (;;) { const spot = find(sim, TRIES * alone.length, 30, () => within(sim, 'coast'), will); if (spot) return spot; }
}

/** How far from a machine the big ones that carry a weapon start: whoever goes to buy has to be able to. */
const VILLAGE = 800;
/** Any place of a ring where nobody is, far from whatever shoots. */
export function somewhere(sim: Sim, ring: RingId, type?: BugId): Spot {
  const big = !!type && !!(BUGS[type] as BugSpec).blow, near = ([x, y]: Spot) => sim.world.machines.some((m) => Math.hypot(m.x - x, m.y - y) < VILLAGE);
  const at = () => { let spot = within(sim, ring); while (big && near(spot)) spot = within(sim, ring); return spot; };
  for (;;) { const spot = find(sim, 80, big ? 90 : 40, at, (x, y) => !sim.bitsNear(x, y, 900).length && !sim.bugsNear(x, y, 1200).some((m) => m.gun)); if (spot) return spot; }
}

/** The ones of a tile are spread over it, so that there is always one in sight, and those that hunt in packs start together, far from the next tile. */
function pack(sim: Sim, i: number, j: number) {
  const { rng } = sim, code = TILE_MAP[j]![i]!, x0 = i * TILE_W, y0 = j * TILE_H, types = PACKS[ringOf(i, j)]['PAG'.includes(code) ? 'town' : 'wild'], loners = types.filter((t) => t !== 'daemon').length;
  if (code === 'X') { sim.bugs.push(newBug(sim, 'firewall', x0 + TILE_W / 2, y0 + TILE_H / 2)); return; }
  const across = Math.ceil(loners / 2), down = Math.ceil(loners / Math.max(1, across)); let lead: Spot | null = null, n = 0;
  for (const type of types) {
    const near = lead, cell = n % across, line = Math.floor(n / across);
    const at = (): Spot => (type !== 'daemon' ? [x0 + ((cell + rng.range(0.1, 0.9)) * TILE_W) / across, y0 + ((line + rng.range(0.1, 0.9)) * TILE_H) / down] : near ? [near[0] + rng.range(-90, 90), near[1] + rng.range(-90, 90)] : [x0 + rng.range(350, TILE_W - 350), y0 + rng.range(350, TILE_H - 350)]);
    const spot = find(sim, 80, 30, at, () => true); if (type === 'daemon') lead ??= spot; else n++;
    // Part of a tile may be sea.
    if (spot) sim.bugs.push(newBug(sim, type, ...spot));
  }
}
export function placeBugs(sim: Sim) {
  for (const ring of RINGS) for (const [i, j] of RING_TILES[ring]) pack(sim, i, j);
  sim.bugs.push(newBug(sim, 'goose', ...somewhere(sim, 'inland')));
  for (const type of Object.keys(BUGS) as BugId[]) for (const ring of RINGS) for (let n = 0; n < ((BUGS[type] as BugSpec).count?.[ring] ?? 0); n++) sim.bugs.push(newBug(sim, type, ...somewhere(sim, ring, type)));
}

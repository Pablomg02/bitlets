/** The ways of playing. What each one is for is in docs/design.md. */
import { MAX_ENTRY } from './economy.ts';

/** `king` is the endless match. Everything that says no mode means that one. */
export const MODES = ['king', 'elimination'] as const;
export type Mode = (typeof MODES)[number];
export const isMode = (v: unknown): v is Mode => MODES.includes(v as never);

/**
 * Elimination: everybody starts at once, whoever is deleted is out, and the island is wiped from the sea inwards until there is one left. Times are seconds from the start.
 */
export const ELIMINATION = {
  /**
   * Bits in a match, and how long those who press Play wait for other people before bots take the places that are left. It starts after `quiet` seconds with nobody else coming in, or `likely` if somebody seems to be about to, and never later than
   * `wait` seconds after the first one.
   */
  size: 24, quiet: 3, likely: 6, wait: 15,
  /** Until when one can upload and leave. Afterwards only the last ones take something home. */
  uploads: 285,
  /** What one may bring, in things. Tokens stay at home: see "Elimination" in docs/design.md. */
  most: 250,
  /** What the first places get on top, never more than what they have won themselves in the match: whoever hides until the end has nothing to multiply. */
  prizes: [400, 200, 120, 60, 60],
  /** Part of what they carried that the other ones with a prize take home. The rest falls, as always. */
  keeps: 0.5,
  /** Seconds that the last one has to pick up what is around and enjoy it. */
  victory: 6,
  /** How far from the edge bots like to be, and the pace in units per second with which they reckon. */
  margin: 130, pace: 190,
  /**
   * The edge: it waits `rests` seconds, closes to a circle of radius `r` in `moves`, and meanwhile being outside takes `hurts` points of health every second. The first circle is the whole island. Each one is inside the one before, and none of
   * them closes faster than the slowest one walks except the first, from which there is half a minute of notice.
   */
  edge: [
    { rests: 125, moves: 50, r: 5000, hurts: 4 },
    { rests: 55, moves: 40, r: 2900, hurts: 6 },
    { rests: 40, moves: 35, r: 1500, hurts: 10 },
    { rests: 35, moves: 30, r: 650, hurts: 15 },
    { rests: 25, moves: 30, r: 0, hurts: 25 },
  ],
} as const;
/** How many places have a prize. */
export const PRIZED = ELIMINATION.prizes.length;
/** What a place gives to whoever has won so many tokens in the match. */
export const prizeFor = (place: number, won: number) => Math.min(ELIMINATION.prizes[place - 1] ?? 0, Math.max(0, Math.floor(won)));
/** Seconds that a match can last at most, without the victory. */
export const LONGEST = ELIMINATION.edge.reduce((n, e) => n + e.rests + e.moves, 0);
/** What one may bring into each one, tokens and things together. */
export const mostIn = (mode: Mode) => (mode === 'elimination' ? ELIMINATION.most : MAX_ENTRY);

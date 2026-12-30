/** What luck alone can explain. The numbers were tried on made-up players of very different skill: docs/telemetry.md says how they did. */

/** Width of the ranges: the truth is outside one in a hundred times. Several weapons are compared at once, so the usual 95% is not enough. */
const Z = 2.576;
/**
 * Deletions that count as one. They come in streaks: one good player, or one busy match, makes many. Bots, all equally skilled, already need
 * more than 3.
 */
export const STREAK = 4;
/**
 * However much people play, a figure never counts as more independent deletions than the different people behind it: a few regulars who love one weapon would end up
 * looking like the weapon. How many they are is only known day by day, so it is the most of one day. Adding the days up would count the regulars again in each, and
 * with ten of them equal weapons would be called different more often than with no count at all. Bots have no favourites, so they have no limit.
 *
 * With none, or when nobody counted them, the least there can be is one.
 */
export const limitOf = (people: number | null) => Math.max(1, people ?? 1);
/** The same for what is not counted by people, such as zones: no more than this, even if more people played. */
export const MOST_UNCOUNTED = 100;
/** Differences below this are not worth touching the balance for, however sure they are. */
export const CLEAR = 1.25;

/** Independent deletions for the ranges of two weapons to separate when one is twice as strong as the other, and to tell a figure from half of it. */
const INDEPENDENT = { compare: (2 * Z / Math.LN2) ** 2, halve: (Z / Math.LN2) ** 2 };
/** Deletions for that. Infinite with so few people that no amount of play is enough. */
export const needed = (what: keyof typeof INDEPENDENT, streak: number, most: number) => (most > INDEPENDENT[what] ? streak / (1 / INDEPENDENT[what] - 1 / most) : Infinity);
/** The fewest people with whom some amount of play is enough. */
export const enough = (what: keyof typeof INDEPENDENT) => Math.floor(INDEPENDENT[what]) + 1;

/** A figure and where the true one may be. `high` is infinite, `null` in JSON, when nothing limits it. */
export interface Range { value: number; low: number; high: number }
export const scale = (r: Range, k: number): Range => ({ value: r.value * k, low: r.low * k, high: r.high * k });
/** What nobody has tried could be anything. It must not look like a sure zero, which everything beats. */
export const UNKNOWN: Range = { value: 0, low: 0, high: Infinity };

/** Range of a count: Byar's approximation to the Poisson limits, good even with none. */
export function countRange(n: number, streak: number, most: number): Range {
  const k = n && 1 / (streak / n + 1 / most), each = k ? n / k : streak, limit = (m: number, z: number) => m && m * Math.max(0, 1 - 1 / (9 * m) + z / (3 * Math.sqrt(m))) ** 3;
  return { value: n, low: limit(k, -Z) * each, high: limit(k + 1, Z) * each };
}
export const perTenMinutes = (n: number, seconds: number, streak: number, most: number) => (seconds ? scale(countRange(n, streak, most), 600 / seconds) : UNKNOWN);
/**
 * Range of how many times `a` happens for each `b`: Wilson's interval for the share of `a`, turned into a ratio. The limit is half as high
 * because skill counts twice: good players delete more and are deleted less.
 */
export function ratioRange(a: number, b: number, streak: number, most: number): Range {
  const n = a + b && 1 / (streak / (a + b) + 1 / (2 * most)), p = a + b ? a / (a + b) : 0.5, middle = n * p + Z * Z / 2, side = Z * Math.sqrt(n * p * (1 - p) + Z * Z / 4), all = n + Z * Z, odds = (x: number) => x / Math.max(0, all - x);
  return { value: b ? a / b : a ? Infinity : 0, low: odds(Math.max(0, middle - side)), high: odds(Math.min(all, middle + side)) };
}
export const above = (a: Range, b: Range) => a.low > b.high && a.value > b.value * CLEAR;

/**
 * How many times more the days differ than independent deletions would. `groups` has the days of each weapon: what happened, what its average
 * would give, and the variance that luck alone would add.
 */
export function streakOf(groups: { got: number; expected: number; variance: number }[][]): number {
  let excess = 0, free = 0;
  for (const group of groups) {
    const days = group.filter((d) => d.variance > 0); free += Math.max(0, days.length - 1);
    for (const d of days) excess += (d.got - d.expected) ** 2 / d.variance;
  }
  return Math.max(STREAK, free ? excess / free : 0);
}

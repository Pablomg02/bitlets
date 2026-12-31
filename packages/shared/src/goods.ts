/**
 * What saved tokens can buy, for ever: only looks, and never by chance. Prices are in tokens, and there is no other way to pay. What a challenge gives is not here. The table with how long each
 * step takes is in docs/design.md.
 */
import type { Part } from './unlocks.ts';

export const GOODS = {
  // Something for the first evening.
  'hat:cone': 200, 'tag:exe': 250, 'trail:cookies': 300, 'eyes:prompt': 400, 'paint:beige': 500, 'hat:mug': 600, 'finish:bars': 700, 'hat:plant': 800, 'wipe:bin': 900,
  // For the first week.
  'color:9': 1000, 'shape:cloud': 1200, 'hat:tinfoil': 1400, 'lift:cloud': 1500, 'paint:cardboard': 1600, 'eyes:crosses': 1800, 'tag:html': 2000, 'trail:packets': 2200, 'shape:floppy': 2500, 'finish:progress': 2800, 'wipe:error': 3000,
  // One takes its time.
  'color:10': 3500, 'paint:hazard': 3500, 'hat:fan': 4000, 'lift:blocks': 4500, 'shape:monitor': 5000, 'trail:pointers': 5500, 'tag:typo': 6000, 'eyes:webcam': 6500, 'paint:blueprint': 7000, 'finish:checker': 7500, 'hat:anvil': 8000, 'wipe:pixels': 8500, 'shape:chip': 9000,
  // To dream of.
  'hat:spinner': 10_000, 'trail:cable': 12_000, 'finish:corrupt': 12_000, 'paint:rgb': 14_000, 'shape:pointer': 15_000, 'lift:saucer': 16_000, 'wipe:void': 18_000, 'tag:verified': 20_000, 'paint:gold': 25_000, 'hat:tophat': 30_000,
} as const satisfies Partial<Record<Part, number>>;
export type Good = keyof typeof GOODS;
/** From the cheapest to the dearest. */
export const GOOD_IDS = (Object.keys(GOODS) as Good[]).sort((a, b) => GOODS[a] - GOODS[b]);
export const isGood = (id: unknown): id is Good => typeof id === 'string' && Object.hasOwn(GOODS, id);
/** From this price on, the shop asks before selling. */
export const DEAR = 3000;

/** What someone with so many tokens could have next: the dearest that they can already pay, and the cheapest that they cannot. */
export function within(tokens: number, owned: ReadonlySet<string>): { now: Good | null; next: Good | null } {
  const left = GOOD_IDS.filter((g) => !owned.has(g)); return { now: left.filter((g) => GOODS[g] <= tokens).at(-1) ?? null, next: left.find((g) => GOODS[g] > tokens) ?? null };
}

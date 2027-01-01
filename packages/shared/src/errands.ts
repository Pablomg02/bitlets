/**
 * Errands from the house: it asks for something from the island and gives a thing for the plot that is not sold. One at a time, chosen out of a few, with no deadline, and changing it loses nothing. Pure
 * functions: the page uses them to show what would happen and the server to decide it. What counts is only what the server has seen in a public match.
 */
import { LEAST_HAUL, advance, type TimedStat } from './challenges.ts';
import type { Stats } from './unlocks.ts';
import type { Plot, PlotRefusal, THINGS, ThingId } from './plot.ts';

/** The big bugs for which helping is enough, and the part of their health that somebody has to take in one life. Challenges only count the last hit. */
export const HELP = { least: 0.1, bugs: ['overflow', 'ransomware'] } as const;
export type HelpedBug = (typeof HELP.bugs)[number];
export const isHelped = (bug: string): bug is HelpedBug => (HELP.bugs as readonly string[]).includes(bug);
/** What lives count only for errands: boxes opened, uploads from the middle of the island with at least LEAST_HAUL won, and big bugs that fell with their help. */
export type ErrandStat = TimedStat | 'boxes' | 'deep' | `help_${HelpedBug}`;
/** What is only given. */
export type GivenId = { [K in ThingId]: (typeof THINGS)[K] extends { given: true } ? K : never }[ThingId];
export interface Errand { stat: ErrandStat; goal: number; gives: GivenId }
/** From the easiest to the hardest, and all over the island. Each one is done once. The ids are in databases. */
export const ERRANDS = {
  worms: { stat: 'bug_worm', goal: 5, gives: 'wormery' },
  boxes: { stat: 'boxes', goal: 4, gives: 'planter' },
  wheels: { stat: 'metres', goal: 1500, gives: 'scooter' },
  miners: { stat: 'bug_miner', goal: 3, gives: 'cart' },
  pact: { stat: 'pacts', goal: 1, gives: 'flag' },
  monolith: { stat: 'bug_monolith', goal: 1, gives: 'shard' },
  centre: { stat: 'deep', goal: 1, gives: 'cloud' },
  overflow: { stat: 'help_overflow', goal: 1, gives: 'goo' },
  ransomware: { stat: 'help_ransomware', goal: 1, gives: 'padlock' },
} as const satisfies Record<string, Errand>;
export type ErrandId = keyof typeof ERRANDS;
export const ERRAND_IDS = Object.keys(ERRANDS) as ErrandId[];
export const isErrand = (v: unknown): v is ErrandId => typeof v === 'string' && Object.hasOwn(ERRANDS, v);
/** How many there are to choose from. */
export const CHOICE = 3;

/** How it goes: the one that they are on, if any, and how much is done of each one that has been started and has not given its thing yet. */
export interface Errands { now: ErrandId | null; values: Partial<Record<ErrandId, number>> }
export const NO_ERRANDS: Errands = { now: null, values: {} };
type Gifts = readonly ThingId[] | undefined;
/** The ones to choose from: the first that have not given their thing yet. */
export const offered = (gifts: Gifts): ErrandId[] => ERRAND_IDS.filter((id) => !gifts?.includes(ERRANDS[id].gives)).slice(0, CHOICE);
export const errandDone = ({ values }: Errands, id: ErrandId) => (values[id] ?? 0) >= ERRANDS[id].goal;
/** The first one that has its thing waiting at the house. */
export const uncollected = (e: Errands): ErrandId | null => ERRAND_IDS.find((id) => errandDone(e, id)) ?? null;

const isOwn = (stat: ErrandStat): stat is Exclude<ErrandStat, TimedStat> => stat === 'boxes' || stat === 'deep' || stat.startsWith('help_');
/** What a life adds to the one that they are on, or null if it does not move. */
export function moveOn(e: Errands, life: Stats): { id: ErrandId; value: number } | null {
  const id = e.now; if (!id) return null; const { stat, goal } = ERRANDS[id], before = e.values[id] ?? 0, value = Math.min(goal, isOwn(stat) ? before + Math.max(0, Math.floor(life[stat] ?? 0)) : advance(stat, before, life));
  return value > before ? { id, value } : null;
}

/** To change the errand, or to take the thing of one that is done. */
export type ErrandAsk = { e: 'choose' | 'collect'; id: ErrandId };
/** Does it, or says why not. What is given belongs to the plot from then on, and it can be put down whenever one likes. */
export function heed(plot: Plot, errands: Errands, { e, id }: ErrandAsk): { plot: Plot; errands: Errands } | PlotRefusal {
  if (e === 'choose') return offered(plot.gifts).includes(id) ? { plot, errands: { ...errands, now: id } } : 'no_thing';
  const { gives } = ERRANDS[id], { [id]: _, ...values } = errands.values; if (!errandDone(errands, id) || plot.gifts?.includes(gives)) return 'not_yours';
  return { plot: { ...plot, gifts: [...(plot.gifts ?? []), gives] }, errands: { now: errands.now === id ? null : errands.now, values } };
}

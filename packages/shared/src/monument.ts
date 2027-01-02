/**
 * What the neighbours of a city build together, one monument after another. Each one asks for something that people do on the island anyway, and nobody gives anything up for it. The bots of the city build
 * every day too, as many as ever whoever lives there, so that it also grows for somebody alone. Everything is counted at midnight (UTC), and only one's own help shows before that. Every number of it is here.
 */
import type { GivenId } from './errands.ts';

/** What a monument can ask for: tokens won and uploaded, bugs deleted and chests opened. */
export type MonumentStat = 'tokens' | 'bugs' | 'chests';
export type Help = Readonly<Record<MonumentStat, number>>;
/** `crew` is what the bots of a city bring in a day, all together, on average. */
export interface MonumentSpec { stat: MonumentStat; goal: number; crew: number; /** The small one, for the plot of whoever has helped. */ gives: GivenId }
/** In the order in which cities build them. Then they go round. Only add at the end: cities count how many they have finished. */
export const MONUMENTS = {
  rocket: { stat: 'tokens', goal: 40_000, crew: 1600, gives: 'minirocket' },
  worm: { stat: 'bugs', goal: 20_000, crew: 800, gives: 'miniworm' },
  clock: { stat: 'chests', goal: 400, crew: 16, gives: 'miniclock' },
} as const satisfies Record<string, MonumentSpec>;
export type MonumentId = keyof typeof MONUMENTS;
export const MONUMENT_IDS = Object.keys(MONUMENTS) as MonumentId[];
export const BUILDING = {
  /** How many times it changes, from the empty site to the whole monument. */ stages: 5,
  /** Days that it takes at least, however much they bring: a stage a day. */ days: 5,
  /** How much the crew of one monument can differ from that of another, and one day from the next. Only the server knows how it went, so nobody can work out what somebody who hides has brought. */ pace: [0.8, 1.2], luck: [0.4, 1.6],
  /** Days that are worked out one by one after nobody has looked for long. What is before them does not count. */ most: 400,
} as const;

/** The one that a city builds after finishing so many. */
export const monumentAt = (n: number): MonumentId => MONUMENT_IDS[n % MONUMENT_IDS.length]!;
/** How many times a city that is on number `n` has finished one of them. */
export const timesBuilt = (id: MonumentId, n: number) => { const i = MONUMENT_IDS.indexOf(id), of = MONUMENT_IDS.length; return Math.floor((n - 1 - i + of) / of); };
/** What a life brings to one of them, whole. */
export const broughtBy = (id: MonumentId, help: Help) => Math.max(0, Math.floor(help[MONUMENTS[id].stat]));
/** What the crew brings in a day. `pace` is that of the whole monument and `luck` that of the day, both from 0 to 1. */
export function crewBrings(id: MonumentId, pace: number, luck: number): number { const of = ([a, b]: readonly [number, number], k: number) => a + (b - a) * k; return Math.round(MONUMENTS[id].crew * of(BUILDING.pace, pace) * of(BUILDING.luck, luck)); }
/** How much of it there is, from 0 to 1, after so many days counting the one that it is. */
export const builtPart = (id: MonumentId, done: number, days: number) => Math.min(1, done / MONUMENTS[id].goal, Math.max(0, days) / BUILDING.days);
/** In whole hundredths and never rounded up, so that it does not look finished before it is. */
export const percentOf = (part: number) => Math.floor(part * 100 + 1e-9);
/** From 0, the empty site, to `BUILDING.stages`, finished. */
export const stageOf = (percent: number) => Math.min(BUILDING.stages, Math.floor((percent * BUILDING.stages) / 100));

/** What the server says to somebody who lives in a city. Of the others only who has helped, by their seats, and never how much. Whoever hides is not among them. */
export interface MonumentState {
  /** How many the city has finished before this one. */ n: number;
  /** With what there was at midnight and what they have brought themselves since. At 100 it opens at the next midnight. */ percent: number;
  /** What they have brought to this one. */ own: number; /** Who had helped by midnight. */ people: readonly number[];
  /** For each kind that there is already, in the order of MONUMENTS: who has helped any of the times, and whether they have. */ past: readonly { people: readonly number[]; own: boolean }[];
}
/** An example, for whoever does not live in a city. */
export const SAMPLE_MONUMENT: MonumentState = { n: 1, percent: 64, own: 0, people: [], past: [{ people: [], own: false }] };

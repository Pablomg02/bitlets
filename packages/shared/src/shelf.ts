/**
 * The shelf of the week: some of the decoration for the plot is only sold now and then. Which, comes from the date alone, so the page and every server say the same. Nothing is ever gone for good: in
 * each place of the shelf a few things take turns, so all of them come back.
 */
import { dealt, weekEnds, weekOf } from './challenges.ts';

/** What takes turns in each place, from what one can have this evening to what one dreams of: a week always has something for everybody. The kinds are in THINGS. */
export const WEEKLY = [
  ['sunflowers', 'mailbox', 'flamingo'],
  ['hammock', 'swing', 'campfire'],
  ['duckpool', 'arcade', 'telescope'],
  ['fountain', 'stage', 'dish'],
] as const;
export type WeeklyId = (typeof WEEKLY)[number][number];
const PLACES: ReadonlyMap<string, number> = new Map(WEEKLY.flatMap((ids, place) => ids.map((id) => [id as string, place])));
export const isWeekly = (id: string): id is WeeklyId => PLACES.has(id);

/** Seconds after the end in which something is still sold: for whoever pressed in time, whatever the message takes to arrive and however far apart the clocks are. The page takes it off the shelf at once. */
export const LATE = 30;
/** Where the draw starts. Any number does: each one is another order. */
const SEED = 61;
const inWeek = (week: number): WeeklyId[] => WEEKLY.map((ids, place) => ids[dealt(ids.length, week, SEED + place)]!);

/** What there is this week, and the first moment in which it is not there any more. */
export const shelfAt = (now: number): { things: WeeklyId[]; ends: number } => { const week = weekOf(now); return { things: inWeek(week), ends: weekEnds(week) }; };
/** Whether something is on sale. What does not take turns always is. */
export const onSale = (id: string, now: number) => !isWeekly(id) || inWeek(weekOf(now)).includes(id) || inWeek(weekOf(now - LATE * 1000)).includes(id);
/** When something that is on sale stops being it: at the end of the week, or of the seconds after the one it was in. */
export const goesAt = (id: string, now: number) => { const week = weekOf(now); return isWeekly(id) && !inWeek(week).includes(id) ? weekEnds(week - 1) + LATE * 1000 : weekEnds(week); };
/** The start of the next week in which something is on the shelf, without this one. */
export function backAt(id: WeeklyId, now: number): number { let week = weekOf(now); while (!inWeek(++week).includes(id)); return weekEnds(week - 1); }

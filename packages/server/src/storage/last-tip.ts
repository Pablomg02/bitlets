import { earning } from '@bitlets/shared';
import { mend } from './plots.ts';

/**
 * Before the step of the database that calls it, servers left tokens in the house: 8 a day times the square root of their capacity, for a day at most. What each plot had waiting at the time of that step, in whole tokens and
 * with the last one complete, so that nobody loses it. Nothing else uses it. A plot that cannot be read gives what had been written down.
 */
export function lastTip(house: number, things: string, paint: string, waiting: number, at: number, now: number): number {
  let there = waiting; try { const { plot } = mend(house, JSON.parse(things), 1, JSON.parse(paint), now), day = Math.round(8 * Math.sqrt(earning(plot, now))); there = Math.max(waiting, Math.min(day, waiting + (day * Math.max(0, Math.min(now - at, 86_400_000))) / 86_400_000)); } catch { /* What had been written down. */ }
  return Number.isFinite(there) ? Math.max(0, Math.ceil(there)) : 0;
}

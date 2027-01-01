/** What an errand of the house says: on the plot, in the menu and at the end of a match. */
import { ERRANDS, HELP, LEAST_HAUL, unitOfStat, type ErrandId } from '@bitlets/shared';
import { decimal, fill, t } from '../i18n/index.ts';

export const errandText = (id: ErrandId) => fill(t().plot.errands.ask[id], { n: decimal(ERRANDS[id].goal / unitOfStat(ERRANDS[id].stat)) });
export const errandHint = (id: ErrandId) => fill(t().plot.errands.hint[id], { least: LEAST_HAUL, part: Math.round(HELP.least * 100) });
/** Rounded down, so it never looks done before it is. Null for what is done at once. */
export const errandCount = (id: ErrandId, value: number): string | null => { const { stat, goal } = ERRANDS[id], u = unitOfStat(stat); return goal === 1 ? null : fill(t().plot.used, { n: decimal(Math.floor((value / u) * 10) / 10), total: decimal(goal / u) }); };

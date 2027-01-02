/** What an errand of the house says: on the plot, in the menu and at the end of a match. */
import { ERRANDS, ERRAND_IDS, FEATS, FEAT_IDS, LEAST_HAUL, MONUMENTS, unitOfStat, STAND_AT, type ErrandId, type FeatId, type MonumentId, type ThingId } from '@bitlets/shared';
import { decimal, fill, t } from '../i18n/index.ts';

export const errandText = (id: ErrandId) => fill(t().plot.errands.ask[id], { n: decimal(ERRANDS[id].goal / unitOfStat(ERRANDS[id].stat)) });
export const errandHint = (id: ErrandId) => fill(t().plot.errands.hint[id], { least: LEAST_HAUL });
/** Rounded down, so it never looks done before it is. Null for what is done at once. */
export const errandCount = (id: ErrandId, value: number): string | null => { const { stat, goal } = ERRANDS[id], u = unitOfStat(stat); return goal === 1 ? null : fill(t().plot.used, { n: decimal(Math.floor((value / u) * 10) / 10), total: decimal(goal / u) }); };
/** How one gets what the house gives without being asked. */
export const featText = (id: FeatId) => (isMonument(id) ? fill(t().plot.feats.city, { name: t().city.monument.name[id] }) : fill(t().plot.feats.how[id], { n: STAND_AT }));
const isMonument = (id: FeatId): id is MonumentId => Object.hasOwn(MONUMENTS, id);
/** What somebody did to be given one of the things that are not sold. */
export function whyGiven(kind: ThingId): string { const id = ERRAND_IDS.find((e) => ERRANDS[e].gives === kind), feat = FEAT_IDS.find((f) => FEATS[f].gives === kind); return id ? errandText(id) : feat ? featText(feat) : ''; }

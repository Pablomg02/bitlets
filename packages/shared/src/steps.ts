/**
 * What the menu opens for somebody new, little by little with each of their first uploads, so that they meet each one when it is of use. The island and the plot explain themselves where they are. It comes out of
 * totals that accounts keep anyway, and uploads never go down, so nothing that has opened closes again. Why in this order is in "The first day" in docs/design.md.
 */
import { BASE_WEAPONS } from './content.ts';

export const STEPS = ['armory', 'league', 'challenges', 'city', 'shop'] as const;
export type Step = (typeof STEPS)[number];
/** Uploads from which each one is open. */
export const OPENS: Record<Step, number> = { armory: 1, league: 2, challenges: 2, city: 3, shop: 4 };
/** Uploads with which everything is. */
export const ALL_OPEN = Math.max(...STEPS.map((s) => OPENS[s]));

/** What whoever had an account before there were steps counts as having uploaded: more than anything asks for. */
export const BEFORE = 99;
/** So many uploads, as far as they open anything. It is what is kept when they are not in the totals, and it can come from a browser. */
export const opening = (uploads: unknown) => (typeof uploads !== 'number' || !Number.isSafeInteger(uploads) || uploads < 0 ? 0 : uploads >= BEFORE ? BEFORE : Math.min(ALL_OPEN, uploads));

/** How far somebody has got. `opened` is among the totals too: the uploads that are not in `uploads`, because they had an account before there were steps, have started over, or made them as a guest and they were lost. */
export const reached = ({ uploads = 0, opened = 0 }: { readonly [stat: string]: number | undefined }) => uploads + opened;
export const hasOpened = (step: Step, reached: number) => reached >= OPENS[step];
/** Whether something of a collection is to start a match with: a basic weapon or a skin of one, which challenges give and are chosen in the inventory. */
export const startsWith = (collection: Iterable<string>) => [...collection].some((c) => c.startsWith('weapon:') || BASE_WEAPONS.some((w) => c.startsWith(`${w}:`) && c !== `${w}:stock`));
/** What opens with the next upload, if there is anything left. */
export const nextSteps = (reached: number): Step[] => STEPS.filter((s) => !hasOpened(s, reached) && hasOpened(s, reached + 1));

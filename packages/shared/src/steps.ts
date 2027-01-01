/**
 * What the menu opens for somebody new, one thing after each of their first uploads, so that they meet each one when it is of use. The island and the plot explain themselves where they are. It comes out of
 * totals that accounts keep anyway, and uploads never go down, so nothing that has opened closes again. Why in this order is in "The first day" in docs/design.md.
 */
export const STEPS = ['armory', 'league', 'city', 'shop', 'challenges'] as const;
export type Step = (typeof STEPS)[number];
/** Uploads from which each one is open. */
export const OPENS: Record<Step, number> = { armory: 1, league: 2, city: 3, shop: 4, challenges: 5 };
/** Uploads with which everything is. */
export const ALL_OPEN = Math.max(...STEPS.map((s) => OPENS[s]));

/** How far somebody has got. `opened` is among the totals of whoever had an account before there were steps, or has started over: it counts as uploads and nothing else. */
export const reached = ({ uploads = 0, opened = 0 }: { readonly [stat: string]: number | undefined }) => Math.max(uploads, opened);
export const hasOpened = (step: Step, reached: number) => reached >= OPENS[step];
/** The next one that will open, or null when they all are. */
export const nextStep = (reached: number): Step | null => STEPS.find((s) => !hasOpened(s, reached)) ?? null;

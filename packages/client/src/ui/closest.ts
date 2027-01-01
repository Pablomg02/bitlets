/** The goal that the end of a match shows: the closest of the ones that there are. */
/** `near` goes from 0 to 1, when it is there. */
export interface Goal { near: number; draw(): HTMLElement }
/** The closest first. Of two as close, the one that was given before. */
export const closest = (goals: readonly Goal[]): Goal[] => [...goals].sort((a, b) => b.near - a.near);
/**
 * How close something is that takes so much more, when a life like this one brings so much: 1 with nothing to go, and a half with one life. A life that has brought little counts as the least that is a haul, so
 * that after being deleted there is still a goal.
 */
export const livesAway = (more: number, life: number, least: number) => { const gives = Math.max(life, least); return more <= 0 ? 1 : gives / (gives + more); };

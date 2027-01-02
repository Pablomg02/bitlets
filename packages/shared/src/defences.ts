/**
 * What defends one's own plot: turrets and something that slows down. They are things of the plot, with a level each. Nothing here helps on the island. Every number of them is here, and those of the waves are in
 * waves.ts. How they were chosen is in "Waves" in docs/design.md.
 */
import type { Plot, Thing, ThingId } from './plot.ts';

/** `price` is what the step up to it costs and `hp` what it stands. */
interface Level { price: number; hp: number }
/** One bullet at a time, to whoever is closest to the servers. */
export interface Gunning extends Level { damage: number; /** Seconds between two shots. */ every: number; range: number }
/** It falls on a place and hurts everybody around. Nothing closer than `near` can be hit. */
export interface Lobbing extends Gunning { near: number; radius: number }
/** Whoever attacks goes slower around it: `slow` is the part of their speed that it takes. Two of them do as much as the best of both. */
export interface Slowing extends Level { slow: number; radius: number }
export const DEFENCES = {
  turret: [
    { price: 250, hp: 120, damage: 8, every: 0.5, range: 210 },
    { price: 700, hp: 180, damage: 11, every: 0.44, range: 225 },
    { price: 2000, hp: 260, damage: 15, every: 0.38, range: 240 },
    { price: 6000, hp: 380, damage: 20, every: 0.32, range: 260 },
  ] satisfies Gunning[],
  mortar: [
    { price: 700, hp: 160, damage: 26, every: 2.6, range: 330, near: 90, radius: 62 },
    { price: 1800, hp: 240, damage: 42, every: 2.45, range: 345, near: 90, radius: 68 },
    { price: 5000, hp: 340, damage: 66, every: 2.3, range: 360, near: 90, radius: 75 },
    { price: 13_000, hp: 500, damage: 100, every: 2.1, range: 380, near: 90, radius: 84 },
  ] satisfies Lobbing[],
  captcha: [
    { price: 150, hp: 140, slow: 0.4, radius: 110 },
    { price: 450, hp: 200, slow: 0.5, radius: 125 },
    { price: 1200, hp: 280, slow: 0.6, radius: 140 },
    { price: 3500, hp: 400, slow: 0.7, radius: 160 },
  ] satisfies Slowing[],
} as const;
export type DefenceId = keyof typeof DEFENCES;
export const DEFENCE_IDS = Object.keys(DEFENCES) as DefenceId[];
export const isDefence = (kind: ThingId): kind is DefenceId => Object.hasOwn(DEFENCES, kind);
/** How many there can be in a plot. It also keeps what the server has to work out within bounds. */
export const MOST_DEFENCES = 24;
/** Of a thing that has levels, from 1. */
export const defenceLevel = ({ level }: Pick<Thing, 'level'>) => level ?? 1;
/** What the next level of one costs, or null if it is the best. */
export const nextDefence = (it: Pick<Thing, 'kind' | 'level'>): number | null => (isDefence(it.kind) ? DEFENCES[it.kind][defenceLevel(it)]?.price ?? null : null);
export const defencesOf = ({ things }: Pick<Plot, 'things'>) => things.filter((t) => isDefence(t.kind));

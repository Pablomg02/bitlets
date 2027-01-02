/**
 * The workbench of one's plot. It puts on a weapon from home a trait that its owner has brought from the island: taking apart a weapon that has one teaches it, for ever, and putting it on another costs a few
 * tokens and a wait. Pure functions: the page uses them to show what can be done and the server to decide it. Every number of it is here. How they were chosen is in "The workbench" in docs/design.md.
 */
import { TRAIT_IDS, WEAPON_IDS, isBase, traitsOf, type TraitId, type WeaponId } from './content.ts';
import { TRAIT_WORTH, gunWorth } from './economy.ts';
import { ELIMINATION } from './modes.ts';
import type { Plot, Thing } from './plot.ts';

/** What the step up to each level costs, the capacity that it asks for and the hours to wait after putting a trait on a weapon. No two prices are the same: that is what tells two presses of the same button from two steps. */
export const BENCH_LEVELS = [
  { price: 800, compute: 32, hours: 24 },
  { price: 2500, compute: 104, hours: 16 },
  { price: 6000, compute: 260, hours: 10 },
  { price: 15_000, compute: 540, hours: 6 },
] as const;
/**
 * What the bench does not do, whoever asks: on every weapon, or only on some. The rule: a trait stays out where it wins 60% or more of its duels against the same weapon without it, with normal bots and with hard ones
 * too. Quick trigger does with all the weapons together, so it goes on none. Big calibre on the raygun is out for another reason: not in general, but when both wear light armour, it needs one hit less. The
 * figures are in "The workbench" in docs/design.md. A weapon with a trait that goes on none is never taken apart.
 */
export const NOT_AT_BENCH: Partial<Record<TraitId, 'any' | readonly WeaponId[]>> = { quick: 'any', strong: ['raygun', 'burst'], swift: ['sniper'] };
/** What putting one on costs: what it is worth, as everything that is bought at home. */
export const TRAIT_COST = TRAIT_WORTH;

/** The traits that it can put on a weapon. */
export const benchTraits = (id: WeaponId): TraitId[] => traitsOf(id).filter((t) => { const no = NOT_AT_BENCH[t]; return no !== 'any' && !no?.includes(id); });
/** Those that it can learn: the ones that go on some weapon. */
export const LEARNABLE: readonly TraitId[] = TRAIT_IDS.filter((t) => WEAPON_IDS.some((w) => benchTraits(w).includes(t)));

/** What an account has of it besides the thing in the plot, which can be sold and bought again: the traits that it knows, and when it last put one on, in milliseconds, or null. */
export interface BenchState { traits: readonly TraitId[]; used: number | null }
export const NO_BENCH: BenchState = { traits: [], used: null };
export const benchOf = ({ things }: Pick<Plot, 'things'>): Thing | null => things.find((t) => t.kind === 'workbench') ?? null;
/** From 1. */
export const benchLevel = ({ level }: Pick<Thing, 'level'>) => level ?? 1;
export const isLevel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= BENCH_LEVELS.length;
/** Milliseconds until it can put on another one. With a better bench the same wait is shorter, and a clock that goes back never makes it longer than a whole one. */
export function benchWait({ used }: BenchState, level: number, now: number): number { const all = BENCH_LEVELS[level - 1]!.hours * 3_600_000; return used === null ? 0 : Math.max(0, Math.min(all, used + all - now)); }

/** To take a stored weapon apart and learn its trait, or to put one on it. `id` is the one of the weapon at home. */
export type BenchAsk = { b: 'learn'; id: number } | { b: 'put'; id: number; trait: TraitId };
/** Why not: there is no bench, it has to wait, it knows that trait, no bench does that one, or not with that weapon, such as one that cannot be lost. */
export type BenchRefusal = 'no_bench' | 'bench_waits' | 'known_trait' | 'not_that_trait' | 'not_that_weapon';
/** A weapon at home. `safe` is for what cannot be lost. */
export interface BenchGun { weapon: WeaponId; trait?: TraitId; safe: boolean }
/** Why a weapon cannot be taken apart, or null. */
export function whyNotLearn({ weapon, trait, safe }: BenchGun, { traits }: BenchState): BenchRefusal | null { return safe || isBase(weapon) || !trait ? 'not_that_weapon' : !LEARNABLE.includes(trait) ? 'not_that_trait' : traits.includes(trait) ? 'known_trait' : null; }
/** What the bench knows and can put on a weapon. */
export const canPut = ({ weapon, trait, safe }: BenchGun, { traits }: BenchState): TraitId[] => (safe || trait || isBase(weapon) ? [] : benchTraits(weapon).filter((t) => traits.includes(t)));
/** With a trait it is worth too much for an elimination, and without one it is not. A trait cannot be taken off, so whoever is about to put it on has to know. */
export const leavesElimination = (id: WeaponId) => gunWorth({ id }) <= ELIMINATION.most && gunWorth({ id }) + TRAIT_WORTH > ELIMINATION.most;
/** Does it, or says why not. Nothing of this takes the weapon or the tokens: that is for whoever calls. */
export function useBench(plot: Plot, state: BenchState, gun: BenchGun, ask: BenchAsk, now: number): { plot: Plot; state: BenchState; cost: number } | BenchRefusal {
  const bench = benchOf(plot); if (!bench) return 'no_bench';
  if (ask.b === 'learn') { const no = whyNotLearn(gun, state); return no ?? { plot: keepBench(plot), state: { ...state, traits: TRAIT_IDS.filter((t) => t === gun.trait || state.traits.includes(t)) }, cost: 0 }; }
  if (!canPut(gun, state).includes(ask.trait)) return !gun.safe && !gun.trait && !isBase(gun.weapon) && !benchTraits(gun.weapon).includes(ask.trait) ? 'not_that_trait' : 'not_that_weapon';
  return benchWait(state, benchLevel(bench), now) > 0 ? 'bench_waits' : { plot: keepBench(plot), state: { ...state, used: now }, cost: TRAIT_COST };
}
/** Once it has been used it is not new any more: it sells for half, and neither buying nor improving it can be undone, nor anything from before that. Otherwise one could have the best one for ten minutes, use it and get everything back. */
export function keepBench(plot: Plot): Plot {
  const bench = benchOf(plot); if (!bench) return plot; const { at, ...kept } = bench, mine = plot.past?.done.some((c) => c.parts.some((p) => 'id' in p && (p.id === bench.id || p.was?.kind === 'workbench')));
  return at === undefined && !mine ? plot : { ...plot, things: plot.things.map((t) => (t === bench ? kept : t)), ...(plot.past && mine ? { past: { n: plot.past.n + 1, done: [] } } : {}) };
}

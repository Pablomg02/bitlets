/**
 * What was given and not found. Everybody starts with some bullets, the first bug of each life always has a Patch, and a few more lend a weapon to whoever only has a basic one.
 * If those went to the inventory, going in and out would make them out of nothing. They are still there for the match, and whoever takes them from somebody else has them as given too.
 */
import { FIRST_WEAPON, type AmmoId, type BugId, type WeaponId } from '../content.ts';
import { addBullets, foundOf, noBullets, type Bullets } from '../gun.ts';
import type { Rng } from '../math.ts';
import type { Supplies } from '../supplies.ts';
import type { Bit, Loot } from './types.ts';

export interface Given {
  /** The bullets it started with. Only what goes over them is its own, also after shooting them. */
  start: Bullets;
  /** Bullets that somebody else had started with, until they are spent, and Patches from the first bug of somebody. */
  ammo: Bullets; patches: number;
}
export const nothingGiven = (start = noBullets()): Given => ({ start, ammo: noBullets(), patches: 0 });

const own = ({ ammo, given }: Bit, id: AmmoId) => Math.max(0, ammo[id] - given.start[id] - given.ammo[id]);
/** What it can take to the inventory. */
export function suppliesOut(b: Bit): Supplies {
  let given = b.given.patches; const ammo = noBullets(); for (const id in ammo) ammo[id as AmmoId] = own(b, id as AmmoId);
  return { patches: b.patches.filter((p) => p !== 'patch' || --given < 0), ammo };
}

/** Bugs towards the weapon that they lend: from 1 to as many as it takes, and then again from 1. Zero before the first one. */
export function hunted({ life: { bugs } }: Bit): number { const n = (Object.keys(bugs) as BugId[]).reduce((sum, id) => sum + bugs[id]!, 0); return n && ((n - 1) % FIRST_WEAPON.bugs) + 1; }
/** The weapon that the bug it has just deleted lends to it, if it is time for one. Whoever did not take it, or prefers its own, gets another chance after as many bugs. */
export const lent = (rng: Rng, b: Bit): WeaponId | null => (hunted(b) === FIRST_WEAPON.bugs && !foundOf(b) ? rng.pick(FIRST_WEAPON.one) : null);

/** Picks up what fits of some bullets on the ground. Returns whether there are any left. */
export function takeBullets(b: Bit, l: Loot & { kind: 'ammo' }): boolean {
  const left = addBullets(b, l.ammo, l.value), given = Math.min(l.given ?? 0, l.value - left);
  b.given.ammo[l.ammo] += given; if (l.given) l.given -= given; l.value = left; return left > 0;
}
/** After putting `n` bullets in the magazine: the ones that were given are spent first. What is its own never grows with this. */
export function spendGiven({ ammo, given }: Bit, id: AmmoId, n: number) { given.ammo[id] = Math.max(0, Math.min(given.ammo[id] - n, ammo[id] - given.start[id])); }
/** Half of its bullets, for when it is deleted, and how many of them were given. */
export function bulletsLeft(b: Bit, id: AmmoId) { const value = Math.floor(b.ammo[id] / 2); return { value, given: value - Math.floor(own(b, id) / 2) }; }

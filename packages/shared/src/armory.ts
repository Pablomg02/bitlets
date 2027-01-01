/**
 * The armoury of one's house: what saved tokens buy for a match, and outfits. Pure functions, so the menu shows a price and the server asks the same question again before taking a token.
 * Why it costs what it costs, and why there is a limit, is in "The armoury" in docs/design.md.
 */
import { AMMO, AMMO_IDS, ARMOR, ARMOR_IDS, MAX_PATCHES, PATCH_IDS, WEAPON_IDS, isSold, type ArmorId, type PatchId, type TraitId, type WeaponId } from './content.ts';
import { MAX_STORED, MAX_STORED_PATCHES, isStorable, priceOf } from './economy.ts';
import { noBullets, type Bullets } from './gun.ts';
import type { Worn } from './sim/armor.ts';
import { armorPrice, bulletsPrice, maxStoredBullets, suppliesPrice, type Stock, type Supplies } from './supplies.ts';

export const ARMORY = {
  /** How much of what a thing is worth it asks for. More than a machine, which is the reward for walking to one, and the same number that counts for the limit of what can be brought in. */
  cost: 1,
  /** What everything bought here that is still at home can be worth. What comes back from the island does not count any more. */
  most: 250,
  /** The least that a stored piece of armour must have left, out of all its points, to go again with an outfit. With less, it is a new one that is missing. */
  whole: 0.5,
} as const;

/** What somebody wants to go in with, by kinds. `ammo` is how many bullets on top of the ones that everybody starts with. */
export interface Outfit extends Supplies { weapon: WeaponId | null; armor: ArmorId | null }
/** What there is at home to put it together with. */
export interface Home { weapons: readonly WeaponId[]; armor: readonly Worn[]; supplies: Stock }
/** What is missing and how much all of it costs. `never` is what nobody sells, so it stays out. */
export interface Bill extends Outfit { cost: number; never: (WeaponId | ArmorId)[] }

export const noOutfit = (): Outfit => ({ weapon: null, armor: null, patches: [], ammo: noBullets() });
export const isBare = ({ weapon, armor, patches, ammo }: Outfit) => !weapon && !armor && !patches.length && AMMO_IDS.every((k) => !ammo[k]);
/** What it counts for of what can be brought in, with everything whole. */
export const outfitWorth = ({ weapon, armor, ...rest }: Outfit) => (weapon ? priceOf(weapon) ?? 0 : 0) + (armor ? ARMOR[armor].price : 0) + suppliesPrice(rest);
/** What the armoury asks for something worth so much. */
export const askedFor = (worth: number) => Math.ceil(worth * ARMORY.cost);

/** Copies out of something that a browser has written only what makes sense, or null when it is not an outfit at all. */
export function readOutfit(v: unknown): Outfit | null {
  if (!v || typeof v !== 'object') return null; const { weapon, armor, patches, ammo } = v as Record<string, unknown>, out = noOutfit();
  out.weapon = WEAPON_IDS.find((w) => w === weapon && isStorable(w)) ?? null; out.armor = ARMOR_IDS.find((a) => a === armor) ?? null;
  for (const p of (Array.isArray(patches) ? patches.slice(0, MAX_PATCHES) : []) as unknown[]) { const id = PATCH_IDS.find((k) => k === p); if (id) out.patches.push(id); }
  for (const k of AMMO_IDS) { const n = ammo && typeof ammo === 'object' ? (ammo as Record<string, unknown>)[k] : 0; if (typeof n === 'number' && Number.isSafeInteger(n)) out.ammo[k] = Math.max(0, Math.min(n, AMMO[k].max)); }
  return out;
}

/** The stored weapons that an outfit can ask for, because it only says the kind. One with a trait never goes unless it is chosen: whoever asks for an ordinary one has to get that, and buy it if it is missing. Of what is not sold, any will do. */
export const ordinary = <T extends { weapon: WeaponId; trait?: TraitId }>(list: readonly T[]): T[] => list.filter((w) => !w.trait || !isSold(w.weapon));
/** The piece of that kind with the most points, if it has enough to go again. */
export const bestPiece = <T extends { points: number }>(list: readonly T[], kindOf: (p: T) => ArmorId, id: ArmorId): T | null => list.filter((p) => kindOf(p) === id && p.points >= ARMOR[id].points * ARMORY.whole).sort((a, b) => b.points - a.points)[0] ?? null;

/** What has to be bought to put it together. What is at home is never bought again, so asking twice for the same outfit costs nothing the second time. */
export function billFor(o: Outfit, { weapons, armor, supplies }: Home): Bill {
  const bill: Bill = { ...noOutfit(), cost: 0, never: [] }, there = { ...supplies.patches };
  if (o.weapon && !weapons.includes(o.weapon)) { if (isSold(o.weapon)) bill.weapon = o.weapon; else bill.never.push(o.weapon); }
  if (o.armor && !bestPiece(armor, (p) => p.id, o.armor)) { if (isSold(o.armor)) bill.armor = o.armor; else bill.never.push(o.armor); }
  for (const p of o.patches) if (there[p] > 0) there[p]--; else if (isSold(p)) bill.patches.push(p);
  for (const k of AMMO_IDS) bill.ammo[k] = Math.max(0, o.ammo[k] - supplies.ammo[k]);
  bill.cost = askedFor(outfitWorth(bill)); return bill;
}
/** Why it cannot be bought, other than for lack of tokens: there is no room for it at home, or there would be too much that was bought and has not been used. `bought` is what that is worth now. */
export function whyNotBuy(bill: Bill, { supplies, ...home }: { weapons: number; armor: number; supplies: Stock }, bought: number): 'no_space' | 'armory_full' | null {
  if ((bill.weapon && home.weapons >= MAX_STORED) || (bill.armor && home.armor >= MAX_STORED) || (bill.patches.length && PATCH_IDS.reduce((n, p) => n + supplies.patches[p], bill.patches.length) > MAX_STORED_PATCHES) || AMMO_IDS.some((k) => bill.ammo[k] && supplies.ammo[k] + bill.ammo[k] > maxStoredBullets(k))) return 'no_space';
  return bought + outfitWorth(bill) > ARMORY.most ? 'armory_full' : null;
}
/** What the things bought that are still at home are worth, from how many there are of each one. */
export const boughtWorth = (list: readonly { kind: string; item: string; bought: number; amount: number }[]) => list.reduce((n, { kind, item, bought, amount }) => n + (!bought ? 0 : kind === 'ammo' ? bulletsPrice(item as keyof Bullets, bought) : kind === 'armor' ? armorPrice(item as ArmorId, amount) : (priceOf(item as WeaponId | PatchId) ?? 0) * bought), 0);

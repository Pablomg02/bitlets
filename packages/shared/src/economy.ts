/** Token rules. Pure functions, so the server, the client and the tests agree on every number. */
import { ABILITIES, AMMO, ARMOR, BOMB_VEST, CHARGE, SHOP, WEAPONS, PATCHES, isBase, type Ability, type AbilityId, type AmmoId, type ArmorId, type Gun, type ItemId, type WeaponId } from './content.ts';

/** Saved tokens a player may bring into a match. See "Bringing tokens in" in docs/design.md for why it stops at 500. */
export const ENTRY_OPTIONS = [0, 100, 250, 500] as const;
export const MAX_TEAM = 5;
/** What the first upload of each day (UTC) adds, if that life has won at least LEAST_HAUL. Only in the saved tokens: neither the league nor a challenge counts it. */
export const DAILY = 50;
/** Share of a deleted bit's tokens that drops on the ground. The rest disappears. */
export const DROP_SHARE = 0.5;
export const MIN_DROP = 5;
export const PROTECTED_DAYS = 7;

/** What a bit may be worth when it starts: tokens, plus the price of what it takes from the inventory. */
export const MAX_ENTRY = Math.max(...ENTRY_OPTIONS);
/** Weapons an account can keep between matches, and abilities apart. */
export const MAX_STORED = 10;
/** Consumables that it can keep, whatever their kind. */
export const MAX_STORED_PATCHES = 20;
/** Bullets of each class that it can keep: as many times what a bit carries outside the magazine. */
export const STORED_RESERVES = 4;
/** Basic weapons are always there, so there is nothing to keep. */
export const isStorable = (w: WeaponId) => !isBase(w);
export const abilityPrice = (id: AbilityId): number => { const a: Ability = ABILITIES[id]; return a.price ?? 0; };
/** What a trait counts for of what can be brought in, wherever it comes from: as much as light armour. It makes a weapon neither sell for more nor rarer. */
export const TRAIT_WORTH = 45;
/** What a weapon from the inventory counts for, with its trait. */
export const gunWorth = (gun: Gun) => (typeof gun === 'string' ? priceOf(gun) ?? 0 : (priceOf(gun.id) ?? 0) + (gun.trait ? TRAIT_WORTH : 0));
/** The most tokens that can come along with what is taken from the inventory. Below zero, it does not fit together. `rest` is the price of the armour, the bullets and the consumables: see supplies.ts. */
export const entryWith = (weapon: Gun | null, ability: AbilityId | null = null, rest = 0, /** What fits in all: less in an elimination. */ most = MAX_ENTRY) => most - (weapon ? gunWorth(weapon) : 0) - (ability ? abilityPrice(ability) : 0) - rest;
export const isEntry = (n: unknown): n is number => ENTRY_OPTIONS.includes(n as never);
export const dropOnDeletion = (tokens: number) => Math.max(MIN_DROP, Math.floor(tokens * DROP_SHARE));
/** What uploading adds to the tokens won in that life, from so many on: a reason to stay on the island with a good haul. See "The bonus for staying" in docs/design.md. */
export const BONUS = [{ from: 200, part: 0.1 }, { from: 400, part: 0.2 }, { from: 600, part: 0.3 }, { from: 800, part: 0.4 }, { from: 1200, part: 0.6 }, { from: 1600, part: 0.8 }, { from: 2000, part: 1 }] as const;
/** With somebody, what is picked up together counts for the step as so many times one's own share, at most: no less than it would alone for two, and not the whole haul of a group for a small part of the risk. */
export const BONUS_SHARED = 2;
/** The step that winning so many tokens in a life reaches, or -1. */
export const bonusStep = (reached: number) => BONUS.findLastIndex((s) => reached >= s.from);
/** What it adds to `won`, the ones that are left to upload. */
export const bonusFor = (reached: number, won: number) => Math.floor(won * (BONUS[bonusStep(reached)]?.part ?? 0));
/** Seconds standing still to upload. */
export const uploadSeconds = (tokens: number) => 8 + Math.floor(Math.max(0, tokens) / 100);
/** Each bomb vest costs twice the previous one. `held` counts allies plus unused vests. */
export const bombPrice = (held: number) => BOMB_VEST.price * 2 ** held;

/**
 * What a stored weapon sells for, and also one that is uploaded when there is no room left. Protected weapons are never sold.
 */
export const saleValue = (w: WeaponId) => Math.floor((priceOf(w) ?? 0) / 2);

export const abilitySale = (id: AbilityId) => Math.floor(abilityPrice(id) / 2);

/** What it costs in a machine, or ordered from anywhere. In fives, which are easier to add up. */
export function costOf(item: ItemId, place: keyof typeof SHOP.cost, bombsHeld = 0, bullets: AmmoId | null = null): number | null {
  const worth = priceOf(item, bombsHeld, bullets); return worth === null ? null : Math.max(5, Math.round((worth * SHOP.cost[place]) / 5) * 5);
}
/** What it is worth, which is what counts for selling and for bringing it into a match. Bullets have a price for each class: without one there is nothing to sell. */
export function priceOf(item: ItemId, bombsHeld = 0, bullets: AmmoId | null = null): number | null {
  if (item === 'ammo') return bullets && AMMO[bullets].price;
  if (item === 'bomb') return bombPrice(bombsHeld);
  if (item === 'charge') return CHARGE.price;
  if (item in ARMOR) return ARMOR[item as ArmorId].price;
  if (item in PATCHES) return PATCHES[item as keyof typeof PATCHES].price;
  const w = WEAPONS[item as keyof typeof WEAPONS];
  return w && 'price' in w ? w.price : null;
}

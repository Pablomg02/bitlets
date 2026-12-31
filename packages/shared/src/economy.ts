/** Token rules. Pure functions, so the server, the client and the tests agree on every number. */
import { ABILITIES, AMMO, ARMOR, BOMB_VEST, CHARGE, SHOP, WEAPONS, PATCHES, isBase, type Ability, type AbilityId, type AmmoId, type ArmorId, type ItemId, type WeaponId } from './content.ts';

/** Saved tokens a player may bring into a match. See "Bringing tokens in" in docs/design.md for why it stops at 500. */
export const ENTRY_OPTIONS = [0, 100, 250, 500] as const;
export const MAX_TEAM = 5;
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
/** The most tokens that can come along with what is taken from the inventory. Below zero, it does not fit together. `rest` is the price of the armour, the bullets and the consumables: see supplies.ts. */
export const entryWith = (weapon: WeaponId | null, ability: AbilityId | null = null, rest = 0) => MAX_ENTRY - (weapon ? priceOf(weapon) ?? 0 : 0) - (ability ? abilityPrice(ability) : 0) - rest;
export const isEntry = (n: unknown): n is number => ENTRY_OPTIONS.includes(n as never);
export const dropOnDeletion = (tokens: number) => Math.max(MIN_DROP, Math.floor(tokens * DROP_SHARE));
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

const DAY = 86_400_000;
export const IDLE = { safe: 1000, daily: 0.01, graceDays: 1, maxShare: 0.3 } as const;

/**
 * Tokens left after being away: existing costs compute. Computed when the account is next read, so it needs no background job.
 * `since` is the end of the last match and `settled` the share already charged for this same absence.
 */
export function idleCost(tokens: number, since: number, now: number): number {
  const days = Math.floor((now - since) / DAY) - IDLE.graceDays;
  const exposed = tokens - IDLE.safe;
  if (days <= 0 || exposed <= 0) return 0;
  return Math.floor(exposed * Math.min(IDLE.maxShare, 1 - (1 - IDLE.daily) ** days));
}

/** Bullets, consumables and armour that go from the inventory to a match and back: how much fits and what it is worth. The menu and the server ask the same questions. */
import { AMMO, AMMO_IDS, ARMOR, CHARGE, MAX_PATCHES, PATCHES, PATCH_IDS, type AmmoId, type ArmorId, type PatchId, type WeaponId } from './content.ts';
import { STORED_RESERVES } from './economy.ts';
import { ammoOf, noBullets, suppliesOf, type Bullets } from './gun.ts';

/** What goes into a match, or comes out of it. */
export interface Supplies { patches: PatchId[]; ammo: Bullets }
/** What an account has of each thing. */
export interface Stock { patches: Record<PatchId, number>; ammo: Bullets }
/** Bullets of a class that an account can keep. */
export const maxStoredBullets = (id: AmmoId) => AMMO[id].max * STORED_RESERVES;

export const noSupplies = (): Supplies => ({ patches: [], ammo: noBullets() });
export const noStock = (): Stock => ({ patches: Object.fromEntries(PATCH_IDS.map((id) => [id, 0])) as Stock['patches'], ammo: noBullets() });
export const hasSupplies = ({ patches, ammo }: Supplies) => patches.length > 0 || AMMO_IDS.some((id) => ammo[id] > 0);

/** `AMMO` has the price of two packs. Part of a token counts as a whole one, so that no bullet is free. */
export const bulletsPrice = (id: AmmoId, n: number) => Math.ceil((n * AMMO[id].price) / (AMMO[id].pack * 2));
/** What they count for of what can be brought in. */
export const suppliesPrice = ({ patches, ammo }: Supplies) => patches.reduce((n, p) => n + PATCHES[p].price, 0) + AMMO_IDS.reduce((n, id) => n + bulletsPrice(id, ammo[id]), 0);
/** Nobody can sell them. This is only to count them next to weapons, which are counted as what they would sell for. */
export const suppliesValue = (s: Supplies) => Math.floor(suppliesPrice(s) / 2);
/** A piece is worth less without its points: what charging them is worth. */
export const armorPrice = (id: ArmorId, points: number) => Math.floor(ARMOR[id].price - ((ARMOR[id].points - points) * CHARGE.price) / CHARGE.points);
export const armorSale = (id: ArmorId, points: number) => Math.floor(armorPrice(id, points) / 2);

/** Bullets outside the magazines that come with starting with those weapons. They are for everybody, so they never go to the inventory. */
export function startBullets(weapons: readonly WeaponId[]): Bullets {
  const ammo = noBullets(); for (const w of weapons) { const kind = ammoOf(w); if (kind) ammo[kind] = Math.max(ammo[kind], suppliesOf(w)); }
  return ammo;
}

/**
 * What really goes of what somebody wants to bring: no more than there is, than a bit can carry besides what comes with its weapons, and than `most` is worth. `wanted`
 * may come from a browser, so it can be anything.
 */
export function packSupplies(wanted: unknown, stock: Stock, weapons: readonly WeaponId[], most: number): Supplies {
  const out = noSupplies(), start = startBullets(weapons), { patches, ammo } = (wanted && typeof wanted === 'object' ? wanted : {}) as { patches?: unknown; ammo?: unknown }, there = { ...stock.patches }; let left = most;
  for (const p of (Array.isArray(patches) ? patches.slice(0, MAX_PATCHES) : []) as unknown[]) {
    const id = PATCH_IDS.find((k) => k === p); if (!id || !there[id] || PATCHES[id].price > left) continue;
    there[id]--; left -= PATCHES[id].price; out.patches.push(id);
  }
  for (const id of AMMO_IDS) {
    const n = ammo && typeof ammo === 'object' ? (ammo as Record<string, unknown>)[id] : 0; if (typeof n !== 'number' || !Number.isSafeInteger(n)) continue;
    out.ammo[id] = Math.max(0, Math.min(n, stock.ammo[id], AMMO[id].max - start[id], Math.floor((left * AMMO[id].pack * 2) / AMMO[id].price))); left -= bulletsPrice(id, out.ammo[id]);
  }
  return out;
}
/** Why one more of a consumable cannot go with those, if there is a reason. `most` is what all the supplies can be worth: bullets make room for consumables. */
export function whyNot(id: PatchId, { patches }: Supplies, stock: Stock, most: number): 'none' | 'full' | 'price' | null {
  if (patches.filter((p) => p === id).length >= stock.patches[id]) return 'none';
  if (patches.length >= MAX_PATCHES) return 'full';
  return suppliesPrice({ patches: [...patches, id], ammo: noBullets() }) > most ? 'price' : null;
}
/** Whether something of what is wanted stays only because of its price. */
export function isCutShort(wanted: unknown, stock: Stock, weapons: readonly WeaponId[], most: number) {
  const size = ({ patches, ammo }: Supplies) => patches.length + AMMO_IDS.reduce((n, id) => n + ammo[id], 0); return size(packSupplies(wanted, stock, weapons, most)) < size(packSupplies(wanted, stock, weapons, Infinity));
}

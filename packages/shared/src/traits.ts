/** How the trait of a weapon is chosen, and how it and the upgrades travel. What each one does is in TRAITS and UPGRADES, in content.ts. */
import { TRAITS, TRAIT_IDS, WEAPON_SKINS, traitsOf, type Mk, type Trait, type TraitId, type WeaponSkin } from './content.ts';
import type { Held } from './gun.ts';
import type { Rng } from './math.ts';

/** The same weapon, and `odds` of 1 that it has one of those that suit it, all as likely. */
export function withTrait(rng: Rng, w: Held, odds: number): Held {
  const fit = traitsOf(w.id); return fit.length && rng.chance(odds) ? { ...w, trait: rng.pick(fit) } : w;
}

/** A skin, a trait and the upgrades in one number, so that they take hardly more room in a snapshot than the skin did. */
const SKINS = 8, TRAITS_MOST = 8;
export const packFinish = ({ skin, trait, mk }: Pick<Held, 'skin' | 'trait' | 'mk'>) => WEAPON_SKINS.indexOf(skin) + ((trait ? TRAIT_IDS.indexOf(trait) + 1 : 0) + (mk ?? 0) * TRAITS_MOST) * SKINS;
export function unpackFinish(n: number): { skin: WeaponSkin; trait?: TraitId; mk?: Mk } { const rest = Math.floor(n / SKINS), trait = TRAIT_IDS[(rest % TRAITS_MOST) - 1], mk = Math.floor(rest / TRAITS_MOST); return { skin: WEAPON_SKINS[n % SKINS]!, ...(trait ? { trait } : {}), ...(mk ? { mk: mk as Mk } : {}) }; }
export const isTrait = (t: unknown): t is TraitId => (TRAIT_IDS as readonly unknown[]).includes(t);
/** What a trait changes, in percent, for the texts that tell it: how much more or less of each thing. */
export function traitWords(id: TraitId): Record<'damage' | 'rate' | 'range' | 'magazine', number> {
  const { damage = 1, rate = 1, range = 1, magazine = 1 }: Trait = TRAITS[id], off = (k: number) => Math.round(Math.abs(k - 1) * 100); return { damage: off(damage), rate: off(1 / rate), range: off(range), magazine: off(magazine) };
}

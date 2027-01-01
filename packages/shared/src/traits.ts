/** How the trait of a weapon is chosen, and how it travels. What each one does is in TRAITS, in content.ts. */
import { TRAITS, TRAIT_IDS, WEAPON_SKINS, traitsOf, type Trait, type TraitId, type WeaponSkin } from './content.ts';
import type { Held } from './gun.ts';
import type { Rng } from './math.ts';

/** The same weapon, and `odds` of 1 that it has one of those that suit it, all as likely. */
export function withTrait(rng: Rng, w: Held, odds: number): Held {
  const fit = traitsOf(w.id); return fit.length && rng.chance(odds) ? { ...w, trait: rng.pick(fit) } : w;
}

/** A skin and a trait in one number, so that they take no more room in a snapshot than the skin did. */
const SKINS = 8;
export const packFinish = ({ skin, trait }: Pick<Held, 'skin' | 'trait'>) => WEAPON_SKINS.indexOf(skin) + (trait ? TRAIT_IDS.indexOf(trait) + 1 : 0) * SKINS;
export function unpackFinish(n: number): { skin: WeaponSkin; trait?: TraitId } { const trait = TRAIT_IDS[Math.floor(n / SKINS) - 1]; return { skin: WEAPON_SKINS[n % SKINS]!, ...(trait ? { trait } : {}) }; }
export const isTrait = (t: unknown): t is TraitId => (TRAIT_IDS as readonly unknown[]).includes(t);
/** What a trait changes, in percent, for the texts that tell it: how much more or less of each thing. */
export function traitWords(id: TraitId): Record<'damage' | 'rate' | 'range' | 'magazine' | 'reload', number> {
  const { damage = 1, rate = 1, range = 1, magazine = 1, reload = 1 }: Trait = TRAITS[id], off = (k: number) => Math.round(Math.abs(k - 1) * 100); return { damage: off(damage), rate: off(1 / rate), range: off(range), magazine: off(magazine), reload: off(reload) };
}

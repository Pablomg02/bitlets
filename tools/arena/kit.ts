import { ARMOR_IDS, PATCH_IDS, WEAPON_IDS, ammoOf, noBullets, traitsOf, type ArmorId, type PatchId, type Supplies, type TraitId, type WeaponId } from '@bitlets/shared';

/** What somebody starts each life with in the matches, instead of what bots usually do. */
export interface Kit { weapon: WeaponId | null; trait?: TraitId; armor: ArmorId | null; supplies: Supplies; tokens: number }
/** A weapon, perhaps with a trait: `raygun` or `raygun-long`. Null if it is neither. */
export function gunOf(text: string): { id: WeaponId; trait?: TraitId } | null {
  const [id, trait, more] = text.split('-'), w = WEAPON_IDS.find((o) => o === id), t = w && traitsOf(w).find((o) => o === trait); return !w || more !== undefined || (trait !== undefined && !t) ? null : { id: w, ...(t ? { trait: t } : {}) };
}
/** What comes after the level: `+rifle+light+2patch+60ammo+100tokens`, where `ammo` is for its weapon, or `+nothing`, which is a basic weapon and no more. Null if there is nothing. */
export function kitOf(spec: string): Kit | null {
  const [, ...parts] = spec.split('+'); if (!parts.length) return null; const kit: Kit = { weapon: null, armor: null, supplies: { patches: [], ammo: noBullets() }, tokens: 0 };
  for (const p of parts) {
    const gun = gunOf(p); if (gun) { kit.weapon = gun.id; if (gun.trait) kit.trait = gun.trait; continue; }
    const [, many, id] = /^(\d*)([a-z]+)$/.exec(p) ?? [], n = Number(many || 1), kind = kit.weapon && ammoOf(kit.weapon); if (id === 'nothing') continue;
    if (ARMOR_IDS.includes(id as ArmorId)) kit.armor = id as ArmorId; else if (PATCH_IDS.includes(id as PatchId)) kit.supplies.patches.push(...Array<PatchId>(n).fill(id as PatchId));
    else if (id === 'tokens') kit.tokens = n; else if (id === 'ammo' && kind) kit.supplies.ammo[kind] = n; else throw new Error(`"${p}" is not something to start with, such as rifle, rifle-long, light, 2patch, 60ammo after a weapon, 100tokens or nothing`);
  }
  return kit;
}

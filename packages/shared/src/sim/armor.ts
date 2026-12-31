/**
 * Armour: points that are spent before health. They never come back by themselves, only a machine charges them. The piece stays on when it is empty and falls
 * half charged, because whoever is deleted has always run out: if the points were everything, there would never be any armour to take from anybody.
 */
import { ARMOR, ARMOR_DROPS, ARMOR_IDS, type ArmorId, type BugId } from '../content.ts';
import type { Rng } from '../math.ts';

/** A piece and the points it has left. */
export interface Worn { id: ArmorId; points: number }

export const fullArmor = (id: ArmorId): Worn => ({ id, points: ARMOR[id].points });
const rank = (id: ArmorId) => ARMOR_IDS.indexOf(id);
/** Whether `other` is worth changing for: a better piece, whatever it has left, or the same one with more. */
export const isBetter = (mine: Worn | null, other: Worn) => !mine || rank(other.id) > rank(mine.id) || (other.id === mine.id && other.points >= mine.points + 1);
/** Whether a machine would only sell something worse, or the same. */
export const outranks = (mine: Worn | null, id: ArmorId) => mine !== null && rank(mine.id) >= rank(id);

/** Spends the points and returns the damage that gets through. */
export function absorb(worn: Worn | null, damage: number): number {
  if (!worn) return damage;
  const cut = Math.min(worn.points, damage); worn.points -= cut; return damage - cut;
}
/** Changes one piece for another without losing anything: the fuller half goes with the new one and the rest stays in the old one. */
export function exchange(mine: Worn | null, other: Worn): { worn: Worn; left: Worn | null } {
  if (!mine) return { worn: { ...other }, left: null };
  return { worn: { id: other.id, points: Math.max(other.points, mine.points) }, left: { id: mine.id, points: Math.min(other.points, mine.points) } };
}
/** What whoever deletes it can take. */
export const remains = (worn: Worn): Worn => ({ id: worn.id, points: Math.max(worn.points, ARMOR[worn.id].points / 2) });

/** What a bug drops, if anything. */
export function armorFrom(rng: Rng, type: BugId): Worn | null {
  const odds = ARMOR_DROPS[type]; if (!odds) return null;
  let left = rng.next(); for (const id of ARMOR_IDS) if ((left -= odds[id] ?? 0) < 0) return fullArmor(id);
  return null;
}

/** In a single number for the snapshots: 0 is nothing. An empty piece is still a piece. */
export const packArmor = (w: Worn | null) => (w ? (rank(w.id) + 1) * 1000 + Math.ceil(w.points) : 0);
export const unpackArmor = (n: number): Worn | null => (n ? { id: ARMOR_IDS[Math.floor(n / 1000) - 1]!, points: n % 1000 } : null);

import type { DatabaseSync } from 'node:sqlite';
import { AMMO_IDS, ARMOR, billFor, boughtWorth, ordinary, readOutfit, whyNotBuy, type AmmoId, type ArmorId, type Bill, type PatchId, type Stock, type Supplies, type TraitId, type WeaponId } from '@bitlets/shared';

/** What is at home, as `Accounts` counts it: without what is protected where it says how much room is taken. */
export interface Kept { weapons: { id: WeaponId; trait?: TraitId; protected: boolean }[]; armor: { id: ArmorId; points: number }[]; supplies: Stock }
/** How each thing goes into the inventory. */
export interface Chest { weapon(id: WeaponId): void; armor(id: ArmorId): void; count(kind: 'ammo' | 'patch', item: AmmoId | PatchId, n: number): void }
type Kind = 'weapon' | 'armor' | 'ammo' | 'patch';
/** How many of each thing were bought, by kind and item, and for weapons by trait: the workbench may have put one on. */
export type Marks = ReadonlyMap<string, number>;
/** What of an outfit is at home again: the rows of the weapon and the armour, and the bullets and consumables that fitted. */
export interface Back { weapon: { row: number; id: WeaponId; trait?: TraitId } | null; armor: { row: number; id: ArmorId } | null; supplies: Supplies }

export const noMarks: Marks = new Map();
/** With the armour whole, whatever it has left. */
const worthOf = (marks: Marks) => boughtWorth([...marks].map(([k, bought]) => { const [kind, item] = k.split(':') as [Kind, string]; return { kind, item, bought, amount: kind === 'armor' ? ARMOR[item as ArmorId].points : 1 }; }));

/**
 * What saved tokens buy for a match. A browser asks for an outfit and never for things: what is missing is worked out here with what is at home at that moment. So the second of two tabs, or an
 * answer that got lost and is asked for again, finds that nothing is missing. The `bought` of each row of `stored` is how many came from here and have not won anything on the island: a life takes them
 * with it, and `back` puts them where they were when it comes home with nothing. Otherwise landing and uploading at once would go round the limit.
 */
export class Armories {
  private db: DatabaseSync;
  constructor(db: DatabaseSync) { this.db = db; }

  /** What was bought and is still at home is worth this much. */
  worth(account: number): number { return boughtWorth(this.db.prepare('SELECT kind, item, amount, bought FROM stored WHERE account = ? AND bought > 0').all(account) as { kind: Kind; item: string; amount: number; bought: number }[]); }
  private marks(account: number): Marks { const all = new Map<string, number>(); for (const r of this.db.prepare('SELECT kind, item, trait, bought FROM stored WHERE account = ? AND bought > 0').all(account) as { kind: Kind; item: string; trait: string | null; bought: number }[]) { const k = `${r.kind}:${r.item}${r.trait ? `:${r.trait}` : ''}`; all.set(k, (all.get(k) ?? 0) + r.bought); } return all; }
  /** Does something that takes things out of the inventory, and says how many of them had been bought. */
  taking<T>(account: number, take: () => T): { taken: T; marks: Marks } {
    const before = this.marks(account), taken = take(), left = this.marks(account); return { taken, marks: new Map([...before].map(([k, n]) => [k, n - (left.get(k) ?? 0)] as const).filter(([, n]) => n > 0)) };
  }
  /** What a life took and has brought back counts as bought again, and nothing else of what it has brought. Call it in the transaction that stores it. */
  back(account: number, marks: Marks, { weapon, armor, supplies }: Back) {
    const row = this.db.prepare('UPDATE stored SET bought = 1 WHERE id = ?'), some = this.db.prepare('UPDATE stored SET bought = min(amount, bought + ?) WHERE account = ? AND kind = ? AND item = ?');
    if (weapon && marks.has(`weapon:${weapon.id}${weapon.trait ? `:${weapon.trait}` : ''}`)) row.run(weapon.row); if (armor && marks.has(`armor:${armor.id}`)) row.run(armor.row);
    for (const p of new Set(supplies.patches)) some.run(Math.min(marks.get(`patch:${p}`) ?? 0, supplies.patches.filter((q) => q === p).length), account, 'patch', p);
    for (const k of AMMO_IDS) if (supplies.ammo[k]) some.run(Math.min(marks.get(`ammo:${k}`) ?? 0, supplies.ammo[k]), account, 'ammo', k);
  }
  /** What it takes to complete an outfit, or why it cannot be. `away` is what was bought and is on the island right now: it may come back. `cost` is the price that the player has seen: at any other nothing is bought. */
  bill(account: number, asked: unknown, cost: unknown, { weapons, armor, supplies }: Kept, away: Marks): Bill | 'bad_request' | 'new_price' | 'no_space' | 'armory_full' {
    const outfit = readOutfit(asked); if (!outfit) return 'bad_request';
    const bill = billFor(outfit, { weapons: ordinary(weapons.map((w) => ({ ...w, weapon: w.id }))).map((w) => w.id), armor, supplies }); if (!bill.cost || cost !== bill.cost) return 'new_price';
    return whyNotBuy(bill, { weapons: weapons.filter((w) => !w.protected).length, armor: armor.length, supplies }, this.worth(account) + worthOf(away)) ?? bill;
  }
  /** Call it in the transaction that takes the tokens. */
  put(account: number, { weapon, armor, patches, ammo }: Bill, chest: Chest) {
    const mark = (kind: Kind, item: string, n: number) => this.db.prepare('UPDATE stored SET bought = bought + ? WHERE id = (SELECT max(id) FROM stored WHERE account = ? AND kind = ? AND item = ?)').run(n, account, kind, item);
    if (weapon) { chest.weapon(weapon); mark('weapon', weapon, 1); } if (armor) { chest.armor(armor); mark('armor', armor, 1); }
    for (const p of patches) { chest.count('patch', p, 1); mark('patch', p, 1); } for (const k of AMMO_IDS) if (ammo[k]) { chest.count('ammo', k, ammo[k]); mark('ammo', k, ammo[k]); }
  }
}

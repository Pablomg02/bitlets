import type { DatabaseSync } from 'node:sqlite';
import { AMMO_IDS, billFor, boughtWorth, readOutfit, whyNotBuy, type AmmoId, type ArmorId, type Bill, type PatchId, type Stock, type WeaponId } from '@bitlets/shared';

/** What is at home, as `Accounts` counts it: without what is protected where it says how much room is taken. */
export interface Kept { weapons: { id: WeaponId; protected: boolean }[]; armor: { id: ArmorId; points: number }[]; supplies: Stock }
/** How each thing goes into the inventory. */
export interface Chest { weapon(id: WeaponId): void; armor(id: ArmorId): void; count(kind: 'ammo' | 'patch', item: AmmoId | PatchId, n: number): void }
type Kind = 'weapon' | 'armor' | 'ammo' | 'patch';

/**
 * What saved tokens buy for a match. A browser asks for an outfit and never for things: what is missing is worked out here with what is at home at that moment. So the second of two tabs, or an
 * answer that got lost and is asked for again, finds that nothing is missing. The `bought` of each row of `stored` is how many came from here and have not been to the island.
 */
export class Armories {
  private db: DatabaseSync;
  constructor(db: DatabaseSync) { this.db = db; }

  /** What was bought and is still at home is worth this much. */
  worth(account: number): number { return boughtWorth(this.db.prepare('SELECT kind, item, amount, bought FROM stored WHERE account = ? AND bought > 0').all(account) as { kind: Kind; item: string; amount: number; bought: number }[]); }
  /** What it takes to complete an outfit, or why it cannot be. `cost` is the price that the player has seen: at any other nothing is bought. */
  bill(account: number, asked: unknown, cost: unknown, { weapons, armor, supplies }: Kept): Bill | 'bad_request' | 'new_price' | 'no_space' | 'armory_full' {
    const outfit = readOutfit(asked); if (!outfit) return 'bad_request';
    const bill = billFor(outfit, { weapons: weapons.map((w) => w.id), armor, supplies }); if (!bill.cost || cost !== bill.cost) return 'new_price';
    return whyNotBuy(bill, { weapons: weapons.filter((w) => !w.protected).length, armor: armor.length, supplies }, this.worth(account)) ?? bill;
  }
  /** Call it in the transaction that takes the tokens. */
  put(account: number, { weapon, armor, patches, ammo }: Bill, chest: Chest) {
    const mark = (kind: Kind, item: string, n: number) => this.db.prepare('UPDATE stored SET bought = bought + ? WHERE id = (SELECT max(id) FROM stored WHERE account = ? AND kind = ? AND item = ?)').run(n, account, kind, item);
    if (weapon) { chest.weapon(weapon); mark('weapon', weapon, 1); } if (armor) { chest.armor(armor); mark('armor', armor, 1); }
    for (const p of patches) { chest.count('patch', p, 1); mark('patch', p, 1); } for (const k of AMMO_IDS) if (ammo[k]) { chest.count('ammo', k, ammo[k]); mark('ammo', k, ammo[k]); }
  }
}

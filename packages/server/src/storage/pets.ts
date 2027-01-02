import type { DatabaseSync } from 'node:sqlite';
import { newcomer, petFrom, tend, type Pet, type PetAsk, type PetId, type PetRefusal } from '@bitlets/shared';

/** The bugs that each account has brought alive from the island: one row for each. What they can do is in pets.ts, in the shared package. Call everything in a transaction. */
export class Pets {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  of(account: number): Pet[] { return (this.db.prepare('SELECT id, kind, name, out FROM pets WHERE account = ? ORDER BY id').all(account) as { id: number; kind: string; name: string; out: number }[]).map(petFrom).filter((p) => p !== null); }
  /** Takes in those that have come with an upload. Returns the ones for which there was no room, which have gone free. */
  add(account: number, kinds: readonly PetId[]): PetId[] {
    const left: PetId[] = [], pets = this.of(account);
    for (const kind of kinds) {
      if (!newcomer(pets, 0, kind)) { left.push(kind); continue; }
      // Its name comes from its number, which only the database gives.
      const { id } = this.db.prepare("INSERT INTO pets (account, kind, name, out, since) VALUES (?, ?, '', 0, ?) RETURNING id").get(account, kind, this.now()) as { id: number }, pet = newcomer(pets, id, kind)!; this.write(account, pet); pets.push(pet);
    }
    return left;
  }
  private write(account: number, { id, name, out }: Pet) { this.db.prepare('UPDATE pets SET name = ?, out = ? WHERE id = ? AND account = ?').run(name, Number(out), id, account); }
  ask(account: number, ask: PetAsk): PetRefusal | null {
    const r = tend(this.of(account), ask); if (typeof r === 'string') return r;
    if (ask.p === 'free') this.db.prepare('DELETE FROM pets WHERE id = ? AND account = ?').run(ask.id, account); else this.write(account, r.find((p) => p.id === ask.id)!); return null;
  }
}

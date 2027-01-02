import type { DatabaseSync } from 'node:sqlite';
import { wavesDay, type WaveState } from '@bitlets/shared';

/** How each account has done against the waves: its best round, and what broke on the last day that it defended its plot. The next day all of it is whole, so nothing has to be deleted for that. Call `add` in a transaction. */
export class Waves {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }
  of(account: number): WaveState {
    const r = this.db.prepare('SELECT best, day, broken FROM waves WHERE account = ?').get(account) as { best: number; day: number; broken: string } | undefined; if (!r) return { best: 0, broken: [] };
    return { best: r.best, broken: r.day === wavesDay(this.now()) ? (JSON.parse(r.broken) as number[]) : [] };
  }
  /** Writes down a round that began on `day`. Adding it twice is the same as once. */
  add(account: number, { held, broken, day }: { held: number; broken: readonly number[]; day: number }) {
    const r = this.db.prepare('SELECT best, day, broken FROM waves WHERE account = ?').get(account) as { best: number; day: number; broken: string } | undefined, same = r && r.day === day, all = same ? [...new Set([...(JSON.parse(r.broken) as number[]), ...broken])] : broken;
    // One that ends after midnight broke things of a day that is over.
    const [on, what] = r && r.day > day ? [r.day, r.broken] : [day, JSON.stringify(all)];
    this.db.prepare('INSERT INTO waves (account, best, day, broken) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (account) DO UPDATE SET best = max(best, ?2), day = ?3, broken = ?4').run(account, held, on, what);
  }
}

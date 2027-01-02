import type { DatabaseSync } from 'node:sqlite';
import { weekOf } from '@bitlets/shared';

/** The best round of each account in the firing range, only of the week that it is from. Bots are nowhere in here: the page works them out, as it does in the city. */
export class Ranges {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }
  /** Keeps a round if it is the best one of this week. False if its week is over. */
  add(account: number, week: number, points: number): boolean {
    if (week !== weekOf(this.now())) return false;
    this.db.prepare('INSERT INTO ranges (account, week, points) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET points = CASE WHEN week = excluded.week THEN max(points, excluded.points) ELSE excluded.points END, week = excluded.week').run(account, week, points); return true;
  }
  best(account: number): number | null { return (this.db.prepare('SELECT points FROM ranges WHERE account = ? AND week = ?').get(account, weekOf(this.now())) as { points: number } | undefined)?.points ?? null; }
  /** Deletes some of the weeks before, at most `most`, and returns how many. */
  forgetExpired(most: number): number { return Number(this.db.prepare('DELETE FROM ranges WHERE account IN (SELECT account FROM ranges WHERE week < ? LIMIT ?)').run(weekOf(this.now()), most).changes); }
}

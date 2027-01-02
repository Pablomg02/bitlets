import { randomInt } from 'node:crypto';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { BUILDING, MONUMENT_IDS, broughtBy, crewBrings, monumentAt, builtPart, percentOf, type Help, type MonumentId, type MonumentState } from '@bitlets/shared';

const DAY = 86_400_000;
/** `n` is how many the city has finished, `since` the day that this one began, `day` the one that has not been counted yet, and `done` what there was when it began, of everybody and the crew. */
interface Row { city: number; n: number; pace: number; since: number; day: number; done: number }
/** From 0 to 1. It is never told to anybody, and nobody can work it out from the seed of something else. */
const chance = () => randomInt(1_000_001) / 1_000_000;

/**
 * What each city builds, and who has helped. Nothing runs at midnight: the days that have ended are counted when somebody of the city looks or brings something, and until then nobody has changed anything. What
 * somebody brings waits in `fresh` and only they see it, until its day is counted. Call everything in a transaction.
 */
export class Monuments {
  private db: DatabaseSync; private now: () => number; private give: (account: number, id: MonumentId) => void; private luck: () => number; private mine?: StatementSync;
  /** `give` is told who has helped with one that is finished. */
  constructor(db: DatabaseSync, now: () => number, give: (account: number, id: MonumentId) => void, luck = chance) { this.db = db; this.now = now; this.give = give; this.luck = luck; }
  private get today() { return Math.floor(this.now() / DAY); }

  /** Counts the days of a city that have ended. The first time that somebody lives there, it begins the first one. */
  private settle(city: number): Row {
    const { today, db } = this; let r = db.prepare('SELECT * FROM monuments WHERE city = ?').get(city) as Row | undefined;
    if (!r) { r = { city, n: 0, pace: this.luck(), since: today, day: today, done: 0 }; db.prepare('INSERT INTO monuments (city, n, pace, since, day, done) VALUES (?, ?, ?, ?, ?, ?)').run(city, r.n, r.pace, r.since, r.day, r.done); return r; }
    // A clock that was ahead and has been put right: that day has not come. By less than that it only waits.
    if (r.day === today || r.day === today + 1) return r; const ahead = r.day > today; if (ahead) { r.day = today; r.since = Math.min(r.since, today); }
    for (let d = Math.max(r.day, today - BUILDING.most); d < today; d++) {
      const id = monumentAt(r.n); if (d === Math.max(r.day, today - BUILDING.most)) r.done += this.count(r);
      r.done += crewBrings(id, r.pace, this.luck()); if (builtPart(id, r.done, d + 1 - r.since) < 1) continue;
      for (const { account } of db.prepare('SELECT account FROM monument_help WHERE city = ? AND n = ? AND added > 0').all(city, r.n) as { account: number }[]) this.give(account, id);
      r = { ...r, n: r.n + 1, pace: this.luck(), since: d + 1, done: 0 };
    }
    r.day = today; db.prepare('UPDATE monuments SET n = ?, pace = ?, since = ?, day = ?, done = ? WHERE city = ?').run(r.n, r.pace, r.since, r.day, r.done, city); return r;
  }
  /** What everybody had brought goes to the monument. */
  private count({ city, n }: Row): number {
    const { sum } = this.db.prepare('SELECT coalesce(sum(fresh), 0) AS sum FROM monument_help WHERE city = ? AND n = ?').get(city, n) as { sum: number };
    if (sum) this.db.prepare('UPDATE monument_help SET added = added + fresh, fresh = 0 WHERE city = ? AND n = ?').run(city, n); return sum;
  }

  /** A life that counts has ended for somebody who lives in that city. What it has brought, or null if nothing that this one asks for. */
  add(account: number, city: number, help: Help): { id: MonumentId; n: number } | null {
    const r = this.settle(city), id = monumentAt(r.n), n = broughtBy(id, help); if (!n) return null;
    this.db.prepare('INSERT INTO monument_help (account, city, n, fresh) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET fresh = fresh + excluded.fresh').run(account, city, r.n, n); return { id, n };
  }
  /** Gives an account what it has won by helping, also in a city where it does not live any more. */
  catchUp(account: number) {
    this.mine ??= this.db.prepare('SELECT m.city FROM monument_help h JOIN monuments m ON m.city = h.city AND m.n = h.n WHERE h.account = ? AND m.day < ?');
    for (const { city } of this.mine.all(account, this.today) as { city: number }[]) this.settle(city);
  }
  /** What somebody who lives there sees. Of the rest, only those that their neighbours can see now: whoever hides or has moved helps, and has helped, without a name. */
  state(account: number, city: number): MonumentState {
    const { n, since, done } = this.settle(city), id = monumentAt(n), own = this.db.prepare('SELECT n, added, fresh FROM monument_help WHERE account = ? AND city = ?').all(account, city) as { n: number; added: number; fresh: number }[], now = own.find((h) => h.n === n);
    const others = this.db.prepare(`SELECT s.seat, h.n FROM monument_help h JOIN seats s ON s.account = h.account AND s.city = h.city JOIN accounts a ON a.id = h.account
      WHERE h.city = ? AND h.added > 0 AND h.account != ? AND s.until IS NOT NULL AND a.in_city = 1 AND a.barred IS NULL ORDER BY s.seat`).all(city, account) as { seat: number; n: number }[], seats = (of: (k: number) => boolean) => [...new Set(others.filter((o) => of(o.n)).map((o) => o.seat))];
    const past = MONUMENT_IDS.slice(0, n).map((_, i) => { const of = (k: number) => k < n && k % MONUMENT_IDS.length === i; return { people: seats(of), own: own.some((h) => of(h.n) && h.added > 0) }; });
    return { n, percent: percentOf(builtPart(id, done + (now?.fresh ?? 0), this.today + 1 - since)), own: now ? now.added + now.fresh : 0, people: seats((k) => k === n), past };
  }
}

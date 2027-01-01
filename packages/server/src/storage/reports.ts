import type { DatabaseSync } from 'node:sqlite';

const DAY = 86_400_000;
/** From one account in a day, and for how many days each one counts. */
export const REPORTS_A_DAY = 10, REPORT_DAYS = 90;
/** Days until somebody can report again a plot that the host has looked at: it may draw something else by then. */
export const AGAIN_DAYS = 7;
/** A plot that somebody has reported: by how many people, and when it was the first and the last time. */
export interface Reported { account: number; name: string; people: number; first: number; last: number }

/**
 * Who has said that a plot draws something it should not. It is only for whoever runs the server to have a look: nothing is hidden by itself, or a few people could hide anybody. The one who is
 * reported is not told, and the tool for hosts does not say who did it.
 */
export class Reports {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /** Saying it twice is saying it once, also when the host has just looked. */
  add(account: number, by: number): 'sent_many' | null {
    const before = this.db.prepare('SELECT at, settled FROM plot_reports WHERE account = ? AND reporter = ?').get(account, by) as { at: number; settled: number } | undefined; if (before && (!before.settled || before.at > this.now() - AGAIN_DAYS * DAY)) return null;
    const { n } = this.db.prepare('SELECT count(*) AS n FROM plot_reports WHERE reporter = ? AND at > ?').get(by, this.now() - DAY) as { n: number }; if (n >= REPORTS_A_DAY) return 'sent_many';
    this.db.prepare('INSERT OR REPLACE INTO plot_reports (account, reporter, at) VALUES (?, ?, ?)').run(account, by, this.now()); return null;
  }
  /** The ones that more people have reported go first. What is out of sight already is settled. */
  list(): Reported[] {
    return (this.db.prepare(`SELECT r.account, a.name, count(*) AS people, min(r.at) AS first, max(r.at) AS last FROM plot_reports r JOIN accounts a ON a.id = r.account
      WHERE r.at > ? AND r.settled = 0 AND a.barred IS NULL GROUP BY r.account ORDER BY people DESC, first`).all(this.now() - REPORT_DAYS * DAY) as unknown as Reported[]).map((r) => ({ ...r }));
  }
  /** Somebody has looked at it. The reports stay for a while, so that the same people do not fill the list again with what has been looked at already. */
  settle(account: number) { this.db.prepare('UPDATE plot_reports SET settled = 1 WHERE account = ?').run(account); }
  /** Returns how many it has deleted, `most` at most. */
  forgetExpired(most: number): number { return Number(this.db.prepare('DELETE FROM plot_reports WHERE (account, reporter) IN (SELECT account, reporter FROM plot_reports WHERE at <= ? LIMIT ?)').run(this.now() - REPORT_DAYS * DAY, most).changes); }
}

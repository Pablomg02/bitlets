import type { DatabaseSync } from 'node:sqlite';

const LASTS = 7 * 86_400_000;
/** Codes kept at once for an account. */
export const MAX_PREVIOUS = 3;

/**
 * The recovery codes an account had before someone replaced them, or put a second step in front of them, with nothing but the password. Each keeps working for a week,
 * so the owner can undo what a thief did. None is ever thrown out to make room: replacing the code a few times would be enough to get rid of the owner's.
 */
export class PreviousRecovery {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  of(account: number): string[] { return (this.db.prepare('SELECT hash FROM previous_recovery WHERE account = ? AND until > ?').all(account, this.now()) as { hash: string }[]).map((r) => r.hash); }
  /** When the last of them stops working, or null. */
  until(account: number): number | null { return (this.db.prepare('SELECT max(until) AS until FROM previous_recovery WHERE account = ? AND until > ?').get(account, this.now()) as { until: number | null }).until; }
  /** Sets the present code aside for a week from now, if there is one. If it was set aside already, the week starts again: only now is it being replaced. */
  keep(account: number) {
    const now = this.now(); this.db.prepare('DELETE FROM previous_recovery WHERE until <= ?').run(now);
    this.db.prepare(`INSERT INTO previous_recovery (account, hash, since, until) SELECT id, recovery, max(?1, coalesce((SELECT max(since) + 1 FROM previous_recovery WHERE account = ?3), 0)), ?2
      FROM accounts WHERE id = ?3 AND recovery != ''
      AND (SELECT count(*) FROM previous_recovery WHERE account = ?3 AND hash != accounts.recovery) < ?4 ON CONFLICT DO UPDATE SET until = excluded.until`).run(now, now + LASTS, account, MAX_PREVIOUS);
  }
  /** Until when one of them works, or null if it does not. */
  untilOf(account: number, hash: string): number | null { return (this.db.prepare('SELECT until FROM previous_recovery WHERE account = ? AND hash = ? AND until > ?').get(account, hash, this.now()) as { until: number } | undefined)?.until ?? null; }
  /**
   * After recovering with one of them, it and the newer ones stop working. The older ones stay: a thief who replaces the code twice has a previous one too, and
   * using it must not get rid of the owner's, which always came before. That is also why no two have the same `since`.
   */
  drop(account: number, used: string) {
    this.db.prepare('DELETE FROM previous_recovery WHERE account = ?1 AND since >= (SELECT since FROM previous_recovery WHERE account = ?1 AND hash = ?2) OR until <= ?3').run(account, used, this.now());
  }
  /** Deletes some of the ones that no longer work, and says how many. */
  forgetExpired(most: number): number {
    return Number(this.db.prepare('DELETE FROM previous_recovery WHERE (account, hash) IN (SELECT account, hash FROM previous_recovery WHERE until <= ? LIMIT ?)').run(this.now(), most).changes);
  }
  /** Only the present one, which is there after turning two-step verification on. */
  dropPresent(account: number) { this.db.prepare('DELETE FROM previous_recovery WHERE account = ? AND hash = (SELECT recovery FROM accounts WHERE id = ?)').run(account, account); }
}

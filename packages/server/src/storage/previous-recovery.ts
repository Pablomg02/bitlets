import type { DatabaseSync } from 'node:sqlite';

const LASTS = 7 * 86_400_000;

/**
 * The recovery code an account had before someone changed it, or put a second step in front of it, with nothing but the password. It keeps working for a week, so
 * the owner can undo what a thief did. There is one place, for the code from before the first of those changes: if later ones replaced it or gave it more
 * time, changing things twice would be enough to get rid of the owner's.
 */
export class PreviousRecovery {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  of(account: number): { hash: string; until: number } | null { return (this.db.prepare('SELECT hash, until FROM previous_recovery WHERE account = ? AND until > ?').get(account, this.now()) as { hash: string; until: number } | undefined) ?? null; }
  /** Sets the present code aside, unless there is one already. */
  keep(account: number) {
    if (this.of(account)) return;
    const now = this.now(); this.db.prepare('DELETE FROM previous_recovery WHERE until <= ?').run(now);
    this.db.prepare('INSERT INTO previous_recovery (account, hash, since, until) SELECT id, recovery, ?, ? FROM accounts WHERE id = ?').run(now, now + LASTS, account);
  }
  drop(account: number) { this.db.prepare('DELETE FROM previous_recovery WHERE account = ?').run(account); }
  /** Only if it is the same as the present one, as after turning two-step verification on. */
  dropPresent(account: number) { this.db.prepare('DELETE FROM previous_recovery WHERE account = ? AND hash = (SELECT recovery FROM accounts WHERE id = ?)').run(account, account); }
}

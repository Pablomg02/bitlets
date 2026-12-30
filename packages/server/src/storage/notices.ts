import type { DatabaseSync } from 'node:sqlite';

/** `end_requested`: someone asked to end two-step verification. `ended`: it did, at the sign-in of that moment. */
export interface Notice { kind: 'end_requested' | 'ended'; at: number }

/**
 * Tells the owner that someone had both the password and the recovery code. It stays after the danger has passed, because using a code stops the request on its
 * own and the owner would never hear of it. Only the latest is kept.
 */
export class Notices {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  leave(account: number, kind: Notice['kind']) { this.db.prepare('INSERT OR REPLACE INTO notices (account, kind, at) VALUES (?, ?, ?)').run(account, kind, this.now()); }
  of(account: number): Notice | null { const n = this.db.prepare('SELECT kind, at FROM notices WHERE account = ?').get(account) as Notice | undefined; return n ? { ...n } : null; }
  dismiss(account: number) { this.db.prepare('DELETE FROM notices WHERE account = ?').run(account); }
  /** Whether the notice is about the recovery code the account still has. A newer one is nobody else's, however old the notice. */
  knowsRecovery(account: number) { return !!this.db.prepare('SELECT 1 FROM notices WHERE account = ? AND new_recovery = 0').get(account); }
  /** Once both secrets are new, neither of the ones that were known works any more and there is nothing left to warn about. */
  renewed(account: number, what: 'password' | 'recovery') {
    this.db.prepare(`UPDATE notices SET new_${what} = 1 WHERE account = ?`).run(account);
    this.db.prepare('DELETE FROM notices WHERE account = ? AND new_password = 1 AND new_recovery = 1').run(account);
  }
}

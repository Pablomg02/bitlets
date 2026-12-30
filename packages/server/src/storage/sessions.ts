import type { DatabaseSync } from 'node:sqlite';
import { digest, newToken } from './passwords.ts';

const DAY = 86_400_000, SESSION_DAYS = 60;
/** How often a session in use is written down. More precision would only be more data about people. */
const SEEN_EVERY = 10 * 60_000;
/** Expired sessions deleted each time someone signs in. The rest wait for the next one, or for the daily job. */
const FORGET_AT_ONCE = 50;
/** Enough for anyone, and it keeps the list short even if someone signs in all day long. */
const MAX_PER_ACCOUNT = 50;

/** `id` names a session without giving access to it. */
export interface Session { id: string; account: number }
export interface Device { browser: string; system: string }
/** Where a request comes from: something like Firefox and Linux, or null if it does not say, and the session it already has. */
export interface Browser { device: Device | null; session: Session | null }
/** A new session. `token` is the cookie; `closed` are the ones it replaces, whose matches have to be cut. */
export interface Entry { account: number; token: string; seconds: number; closed: string[] }
export interface SessionInfo { id: string; created: number; seen: number; device: Device | null; current: boolean }

/** Who is signed in, and where. */
export class Sessions {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /**
   * The session the browser had is closed: its cookie is about to be replaced, and nobody would ever use it or close it again.
   */
  open(account: number, { device, session }: Browser): Entry {
    const token = newToken(), id = newToken().slice(0, 16), now = this.now(), closed = session ? this.close(session.account, session.id) : [];
    closed.push(...this.forgetExpired(FORGET_AT_ONCE));
    this.db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires, browser, system) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(digest(token), id, account, now, now, now + SESSION_DAYS * DAY, device?.browser ?? null, device?.system ?? null);
    closed.push(...this.ids('DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE account = ? AND id != ? ORDER BY seen DESC LIMIT -1 OFFSET ?) RETURNING id', account, id, MAX_PER_ACCOUNT - 1));
    this.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(now, account);
    return { account, token, seconds: SESSION_DAYS * 86_400, closed };
  }

  /**
   * Deletes some of the expired ones and returns them. They let nobody in, but they are kept for a day more: whoever was playing when it happened can finish, and
   * until then the account can still close them.
   */
  forgetExpired(most: number) { return this.ids('DELETE FROM sessions WHERE token IN (SELECT token FROM sessions WHERE expires <= ? LIMIT ?) RETURNING id', this.now() - DAY, most); }

  /** Who a cookie belongs to. */
  of(token: string | null): Session | null {
    if (!token) return null;
    const now = this.now(), s = this.db.prepare('SELECT id, account, seen FROM sessions WHERE token = ? AND expires > ?').get(digest(token), now) as (Session & { seen: number }) | undefined;
    if (!s) return null;
    if (now - s.seen >= SEEN_EVERY) { this.db.prepare('UPDATE sessions SET seen = ? WHERE id = ?').run(now, s.id); this.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(now, s.account); }
    return { id: s.id, account: s.account };
  }
  /** Whether it is still open. Asked again after every wait: it may have been closed from somewhere else. */
  isOpen({ id, account }: Session) { return !!this.db.prepare('SELECT 1 FROM sessions WHERE id = ? AND account = ? AND expires > ?').get(id, account, this.now()); }
  list({ id, account }: Session): SessionInfo[] {
    return (this.db.prepare('SELECT id, created, seen, browser, system FROM sessions WHERE account = ? AND expires > ? ORDER BY seen DESC, created DESC').all(account, this.now()) as { id: string; created: number; seen: number; browser: string | null; system: string | null }[])
      .map(({ browser, system, ...s }) => ({ ...s, device: browser && system ? { browser, system } : null, current: s.id === id }));
  }

  private ids(sql: string, ...values: (string | number)[]) { return (this.db.prepare(sql).all(...values) as { id: string }[]).map((r) => r.id); }
  /** Closes one session of this account, or all except one. Returns the ones that were open. */
  close(account: number, id: string) { return this.ids('DELETE FROM sessions WHERE account = ? AND id = ? RETURNING id', account, id); }
  closeAll(account: number, except = '') { return this.ids('DELETE FROM sessions WHERE account = ? AND id != ? RETURNING id', account, except); }
}

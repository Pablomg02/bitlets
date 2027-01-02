import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { digest, newToken } from './passwords.ts';

const DAY = 86_400_000;
/** Days a session lasts for whoever asks to stay signed in. No other lasts longer, however much it is used. */
export const KEPT_DAYS = 60;
/**
 * How long the others are good for after their last use. They end with the browser, but nobody tells the server that one was closed, and some bring these cookies back
 * when they open again. A day is enough for a laptop that sleeps overnight or for playing at the same time tomorrow, and little for whoever finds a computer left open.
 */
const UNUSED_MS = DAY;
/** How often a session in use is written down. More precision would only be more data about people. */
const SEEN_EVERY = 10 * 60_000;
/** Expired sessions deleted each time someone signs in. The rest wait for the next one, or for the daily job. */
const FORGET_AT_ONCE = 50;
/** Enough for anyone, and it keeps the list short even if someone signs in all day long. */
const MAX_PER_ACCOUNT = 50;

/** `id` names a session without giving access to it. `keptUntil` is when it ends if it outlives the browser, or null if it does not. */
export interface Session { id: string; account: number; keptUntil: number | null }
export interface Device { browser: string; system: string }
/**
 * Where a request comes from: something like Firefox and Linux, or null if it does not say, and the session it already has. `keep` is what the player answered about
 * staying signed in. Without it nobody was asked, and a new session is like the one it replaces.
 */
export interface Browser { device: Device | null; session: Session | null; keep?: boolean; /** How much its address has asked for lately, from 0 to 1, for the queue of passwords. */ used?: number }
/** A new session. `token` is the cookie, for so many `seconds` or, if null, until the browser closes; `closed` are the ones it replaces, whose matches have to be cut. */
export interface Entry { account: number; token: string; seconds: number | null; closed: string[] }
export interface SessionInfo { id: string; created: number; seen: number; device: Device | null; /** Whether it outlives the browser. */ kept: boolean; current: boolean }

/** Who is signed in, and where. */
export class Sessions {
  private db: DatabaseSync; private now: () => number;
  // Keep the compiled statements on this connection. Always look up the session again, including after a wait.
  private byToken?: StatementSync; private openFor?: StatementSync; private byId?: StatementSync;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /**
   * The session the browser had is closed: its cookie is about to be replaced, and nobody would ever use it or close it again.
   *
   * When it takes the place of another without asking, it also ends when that one was going to: nobody said yes to more days than they were told.
   */
  open(account: number, { device, session, keep }: Browser): Entry {
    const token = newToken(), id = newToken().slice(0, 16), now = this.now(), closed = session ? this.close(session.account, session.id) : [];
    const keptUntil = keep === undefined ? session?.keptUntil ?? null : keep ? now + KEPT_DAYS * DAY : null;
    closed.push(...this.forgetExpired(FORGET_AT_ONCE));
    this.db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires, kept, browser, system) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(digest(token), id, account, now, now, keptUntil ?? now + UNUSED_MS, Number(keptUntil !== null), device?.browser ?? null, device?.system ?? null);
    closed.push(...this.ids('DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE account = ? AND id != ? ORDER BY seen DESC LIMIT -1 OFFSET ?) RETURNING id', account, id, MAX_PER_ACCOUNT - 1));
    this.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(now, account);
    return { account, token, seconds: keptUntil === null ? null : Math.ceil((keptUntil - now) / 1000), closed };
  }

  /**
   * Deletes some of the expired ones and returns them. They let nobody in, but they are kept for a day more: whoever was playing when it happened can finish, and
   * until then the account can still close them.
   */
  forgetExpired(most: number) { return this.ids('DELETE FROM sessions WHERE token IN (SELECT token FROM sessions WHERE expires <= ? LIMIT ?) RETURNING id', this.now() - DAY, most); }

  /** Who a cookie belongs to. */
  of(token: string | null): Session | null {
    if (!token) return null;
    this.byToken ??= this.db.prepare('SELECT id, account, seen, expires, kept FROM sessions WHERE token = ? AND expires > ?');
    const now = this.now(), s = this.byToken.get(digest(token), now) as { id: string; account: number; seen: number; expires: number; kept: number } | undefined;
    if (!s) return null;
    // One that has not come yet is from a clock that was ahead.
    if (Math.abs(now - s.seen) >= SEEN_EVERY) this.use(s.id, s.account);
    return { id: s.id, account: s.account, keptUntil: s.kept ? s.expires : null };
  }
  /** Writes down that it is being used, which gives another day to one that ends with the browser. It never brings back one that has ended. */
  private use(id: string, account: number) {
    const now = this.now(), open = this.db.prepare('UPDATE sessions SET seen = ?1, expires = iif(kept, expires, min(?1 + ?2, created + ?3)) WHERE id = ?4 AND expires > ?1').run(now, UNUSED_MS, KEPT_DAYS * DAY, id).changes;
    if (open) this.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(now, account);
  }
  /** A match goes on for hours without asking for anything else, and playing is using the session too. Call what this returns whenever the player does something. */
  follow({ id, account }: Session): () => void {
    let next = this.now() + SEEN_EVERY;
    return () => { if (this.now() < next) return; next = this.now() + SEEN_EVERY; this.use(id, account); };
  }
  /** Whether it is still open. Asked again after every wait: it may have been closed from somewhere else. */
  isOpen({ id, account }: Session) {
    this.openFor ??= this.db.prepare('SELECT 1 FROM sessions WHERE id = ? AND account = ? AND expires > ?');
    return !!this.openFor.get(id, account, this.now());
  }
  /** Whether it is still there, also if it has expired. */
  has(id: string) { this.byId ??= this.db.prepare('SELECT 1 FROM sessions WHERE id = ?'); return !!this.byId.get(id); }
  list({ id, account }: Session): SessionInfo[] {
    return (this.db.prepare('SELECT id, created, seen, kept, browser, system FROM sessions WHERE account = ? AND expires > ? ORDER BY seen DESC, created DESC').all(account, this.now()) as { id: string; created: number; seen: number; kept: number; browser: string | null; system: string | null }[])
      .map(({ browser, system, kept, ...s }) => ({ ...s, kept: !!kept, device: browser && system ? { browser, system } : null, current: s.id === id }));
  }

  private ids(sql: string, ...values: (string | number)[]) { return (this.db.prepare(sql).all(...values) as { id: string }[]).map((r) => r.id); }
  /** Closes one session of this account, or all except one. Returns the ones that were open. */
  close(account: number, id: string) { return this.ids('DELETE FROM sessions WHERE account = ? AND id = ? RETURNING id', account, id); }
  closeAll(account: number, except = '') { return this.ids('DELETE FROM sessions WHERE account = ? AND id != ? RETURNING id', account, except); }
}

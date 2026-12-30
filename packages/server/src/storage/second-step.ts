import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Fleeting } from '../fleeting.ts';
import { bare, newBackupCode } from './passwords.ts';
import type { Session } from './sessions.ts';
import { base32, matchingStep } from './totp.ts';
import type { Vault } from './vault.ts';

const MINUTE = 60_000, DAY = 1440 * MINUTE, PENDING_MS = 10 * MINUTE, BACKUP_CODES = 10;
/** Wrong codes in a row before a wait. It starts at five minutes and doubles each time up to a day. */
const ROUND = 5, FIRST_WAIT = 5 * MINUTE, LONGEST_WAIT = DAY;
/** For whoever lost the phone and the backup codes: it can end after a week, so the owner has time to see it and stop it. A request nobody uses lasts a month. */
const ENDS_AFTER = 7 * DAY, REQUEST_LASTS = 30 * DAY;

export const isBlank = (code: unknown) => typeof code !== 'string' || !bare(code);

/** Where a code comes from: someone getting in, or a session that is already open. Wrong ones are counted apart, so nobody at the door can stop who is inside. */
export type Side = 'entry' | 'session';
/** App codes do not work until that moment, because there were too many wrong ones. */
export type Paused = `paused until ${number}`;

/** Two-step verification: codes from an authenticator app, and backup codes for when there is no phone. */
export class SecondStep {
  private db: DatabaseSync; private now: () => number; private vault: Vault | null;
  /** Secrets shown to someone who has not proved yet that the app has them, by account. Kept in memory: a restart only means scanning again. */
  private pending: Fleeting<number, { session: string; secret: Buffer; failures: number }>;

  constructor(db: DatabaseSync, now: () => number, vault: Vault | null) {
    this.db = db; this.now = now; this.vault = vault; this.pending = new Fleeting(PENDING_MS, now);
    const one = db.prepare('SELECT account, secret FROM two_factor LIMIT 1').get() as { account: number; secret: Uint8Array } | undefined;
    // Better not to start than to refuse every code, and to seal the new secrets with a second key.
    if (one && vault) try { vault.open(one.secret, one.account); } catch { throw new Error('SECRET_KEY (or secret.key in DATA_DIR) is not the one this database was used with. Restore it before starting'); }
  }
  private get key(): Vault { if (!this.vault) throw new Error('Two-step verification needs a key'); return this.vault; }

  isOn(account: number) { return !!this.db.prepare('SELECT 1 FROM two_factor WHERE account = ?').get(account); }
  backupLeft(account: number) { return (this.db.prepare('SELECT count(*) AS n FROM backup_codes WHERE account = ?').get(account) as { n: number }).n; }

  /**
   * Uses up a code. Returns why not, or null when it is right or none is needed. Call it only after a correct password and inside the transaction of
   * whatever the code is for. Whoever has a code has not lost everything, so a right one also stops a request to end two-step verification.
   */
  spend(account: number, code: unknown, side: Side): 'need_code' | 'bad_code' | Paused | null {
    const a = this.db.prepare(`SELECT secret, step, ${side}_failures AS failures, ${side}_wait AS wait FROM two_factor WHERE account = ?`).get(account) as { secret: Uint8Array; step: number; failures: number; wait: number } | undefined;
    if (!a) return null;
    if (isBlank(code)) return 'need_code';
    const typed = bare(code as string), now = this.now();
    // Backup codes work even during a wait, because they cannot be guessed. While there are some left, whoever has the password cannot keep the owner out.
    if (!/^\d{6}$/.test(typed)) return this.spendBackup(account, typed) ? null : 'bad_code';
    if (a.wait > now) return `paused until ${a.wait}`;
    const step = matchingStep(this.key.open(a.secret, account), typed, now, a.step);
    if (step === null) {
      const failures = a.failures + 1, wait = failures % ROUND ? 0 : now + Math.min(LONGEST_WAIT, FIRST_WAIT * 2 ** (failures / ROUND - 1));
      this.db.prepare(`UPDATE two_factor SET ${side}_failures = ?, ${side}_wait = ? WHERE account = ?`).run(failures, wait, account);
      return 'bad_code';
    }
    // A right code forgives one round, not all of them: the owner signing in every day must not give an intruder a fresh start.
    this.db.prepare(`UPDATE two_factor SET step = ?, ${side}_failures = max(0, ${side}_failures - ?), ${side}_wait = 0, ending = NULL WHERE account = ?`).run(step, ROUND, account);
    return null;
  }
  private spendBackup(account: number, typed: string): boolean {
    const wanted = this.key.hash(typed, account); let found: Uint8Array | null = null;
    for (const { hash } of this.db.prepare('SELECT hash FROM backup_codes WHERE account = ?').all(account) as { hash: Uint8Array }[]) if (timingSafeEqual(wanted, hash)) found = hash;
    if (!found || this.db.prepare('DELETE FROM backup_codes WHERE account = ? AND hash = ?').run(account, found).changes !== 1) return false;
    this.keep(account); return true;
  }

  /** The request to end two-step verification: from when it can be carried out and when it stops counting. Null if there is none. */
  request(account: number): { until: number; expires: number } | null {
    const at = (this.db.prepare('SELECT ending FROM two_factor WHERE account = ?').get(account) as { ending: number | null } | undefined)?.ending ?? null;
    return at !== null && this.now() <= at + REQUEST_LASTS ? { until: at + ENDS_AFTER, expires: at + REQUEST_LASTS } : null;
  }
  askToEnd(account: number) { this.db.prepare('UPDATE two_factor SET ending = ? WHERE account = ?').run(this.now(), account); }
  /** Forgets some of the requests that nobody carried out in time, and says how many. */
  forgetExpired(most: number): number {
    return Number(this.db.prepare('UPDATE two_factor SET ending = NULL WHERE account IN (SELECT account FROM two_factor WHERE ending < ? LIMIT ?)').run(this.now() - REQUEST_LASTS, most).changes);
  }
  /** Two-step verification stays, whatever was asked. */
  keep(account: number) { this.db.prepare('UPDATE two_factor SET ending = NULL WHERE account = ?').run(account); }

  /** A new secret, which does nothing until `confirm`. Whatever the account used before keeps working meanwhile. */
  begin({ id, account }: Session): string {
    const secret = randomBytes(20); this.pending.set(account, { session: id, secret, failures: 0 });
    return base32(secret);
  }
  /** Checks that the app has the secret, and only then puts it to use. Returns new backup codes; the old ones stop working. */
  confirm({ id, account }: Session, code: unknown): string[] | 'need_code' | 'bad_code' | 'ticket_expired' {
    const p = this.pending.get(account), now = this.now();
    if (!p || p.session !== id) return 'ticket_expired';
    if (isBlank(code)) return 'need_code';
    const step = matchingStep(p.secret, bare(code as string), now, 0);
    if (step === null) { if (++p.failures >= ROUND) this.pending.delete(account); return 'bad_code'; }
    this.pending.delete(account); this.turnOff(account);
    this.db.prepare('INSERT INTO two_factor (account, secret, since, step) VALUES (?, ?, ?, ?)').run(account, this.key.seal(p.secret, account), now, step);
    return this.newBackupCodes(account);
  }
  /** The ones from before stop working. Only hashes are kept: whoever loses these has to ask for new ones. */
  newBackupCodes(account: number): string[] {
    const codes = Array.from({ length: BACKUP_CODES }, newBackupCode), add = this.db.prepare('INSERT INTO backup_codes (account, hash) VALUES (?, ?)');
    this.db.prepare('DELETE FROM backup_codes WHERE account = ?').run(account);
    for (const c of codes) add.run(account, this.key.hash(bare(c), account));
    return codes;
  }
  /** After a new password whoever was guessing is out, so the count starts again. */
  forgive(account: number) { this.db.prepare('UPDATE two_factor SET entry_failures = 0, entry_wait = 0, session_failures = 0, session_wait = 0 WHERE account = ?').run(account); }
  /** The backup codes hang from this row and go with it. */
  turnOff(account: number) { this.db.prepare('DELETE FROM two_factor WHERE account = ?').run(account); }
}

import type { DatabaseSync } from 'node:sqlite';
import { BASE_WEAPONS, COLORS, DEFAULT_LOOK, EYES, HATS, SHAPES, WEAPONS, idleCost, type Look, type Life, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { transaction } from './database.ts';
import { DECOY, checkSecret, digest, hashSecret, newRecoveryCode, newToken } from './passwords.ts';

const SESSION_DAYS = 60, DAY = 86_400_000;
export type Ending = 'deleted' | 'uploaded' | 'left';
export interface Outcome { life: Life; ending: Ending; tokens: number }

export interface Profile {
  name: string; tokens: number; look: Look; rank: number; created: number;
  /** Tokens spent on idle compute since the last time the profile was read. */
  idle: number;
  weapons: { id: WeaponId; seconds: number; kills: number; deaths: number }[];
  /** Everything ever held, as "weapon:skin". */
  collection: string[];
  totals: Record<string, number>;
  protected: { weapon: WeaponId; skin: WeaponSkin; until: number }[];
}

export type Refusal = 'bad_name' | 'bad_password' | 'name_taken' | 'wrong';
const NAME = /^[\p{L}\p{N}_-]{3,16}$/u;
export const isName = (n: unknown): n is string => typeof n === 'string' && NAME.test(n);
const isPassword = (p: unknown): p is string => typeof p === 'string' && p.length >= 8 && p.length <= 200;

export function cleanLook(v: unknown): Look {
  const l = (v ?? {}) as Partial<Look>, one = <T>(list: readonly T[], x: unknown, d: T) => (list.includes(x as T) ? (x as T) : d);
  return {
    shape: one(SHAPES, l.shape, DEFAULT_LOOK.shape), eyes: one(EYES, l.eyes, DEFAULT_LOOK.eyes), hat: one(HATS, l.hat, DEFAULT_LOOK.hat),
    color: Number.isInteger(l.color) && l.color! >= 0 && l.color! < COLORS.length ? l.color! : DEFAULT_LOOK.color,
  };
}

export class Accounts {
  private db: DatabaseSync;
  private now: () => number;
  /** Told about tokens spent on idle compute. */
  onIdle: (tokens: number) => void = () => {};
  constructor(db: DatabaseSync, now: () => number = Date.now) { this.db = db; this.now = now; }

  async signUp(name: unknown, password: unknown, look: unknown): Promise<{ id: number; recovery: string } | Refusal> {
    if (!isName(name)) return 'bad_name';
    if (!isPassword(password)) return 'bad_password';
    if (this.exists(name)) return 'name_taken';
    const recovery = newRecoveryCode(), [hash, code] = await Promise.all([hashSecret(password), hashSecret(recovery)]);
    try {
      const { lastInsertRowid } = this.db.prepare('INSERT INTO accounts (name, password, recovery, created, look, last_match) VALUES (?, ?, ?, ?, ?, ?)').run(name, hash, code, this.now(), JSON.stringify(cleanLook(look)), this.now());
      const id = Number(lastInsertRowid);
      for (const w of BASE_WEAPONS) this.discover(id, `${w}:stock`);
      return { id, recovery };
    } catch (e) { if (/UNIQUE/.test(String(e))) return 'name_taken'; throw e; }
  }

  async signIn(name: unknown, password: unknown): Promise<number | Refusal> {
    if (!isName(name) || typeof password !== 'string' || password.length > 200) return 'wrong';
    const row = this.db.prepare('SELECT id, password FROM accounts WHERE name = ?').get(name) as { id: number; password: string } | undefined;
    return (await checkSecret(password, row?.password ?? DECOY)) && row ? row.id : 'wrong';
  }

  /** Replaces the password with the recovery code, closes every session and hands out a new code. */
  async recover(name: unknown, code: unknown, password: unknown): Promise<{ id: number; recovery: string } | Refusal> {
    if (!isName(name) || typeof code !== 'string' || code.length > 60) return 'wrong';
    if (!isPassword(password)) return 'bad_password';
    const row = this.db.prepare('SELECT id, recovery FROM accounts WHERE name = ?').get(name) as { id: number; recovery: string } | undefined;
    if (!(await checkSecret(code.trim().toUpperCase(), row?.recovery ?? DECOY)) || !row) return 'wrong';
    const recovery = newRecoveryCode(), [hash, next] = await Promise.all([hashSecret(password), hashSecret(recovery)]);
    transaction(this.db, () => { this.db.prepare('UPDATE accounts SET password = ?, recovery = ? WHERE id = ?').run(hash, next, row.id); this.db.prepare('DELETE FROM sessions WHERE account = ?').run(row.id); });
    return { id: row.id, recovery };
  }

  async checkPassword(id: number, password: unknown): Promise<boolean> {
    const row = this.db.prepare('SELECT password FROM accounts WHERE id = ?').get(id) as { password: string } | undefined;
    return !!row && typeof password === 'string' && password.length <= 200 && checkSecret(password, row.password);
  }
  erase(id: number) { this.db.prepare('DELETE FROM accounts WHERE id = ?').run(id); }

  exists(name: string) { return !!this.db.prepare('SELECT 1 FROM accounts WHERE name = ?').get(name); }
  nameOf(id: number) { return (this.db.prepare('SELECT name FROM accounts WHERE id = ?').get(id) as { name: string } | undefined)?.name ?? null; }

  /* ---------- Sessions ---------- */
  openSession(account: number): { token: string; seconds: number } {
    const token = newToken();
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(this.now());
    this.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), account, this.now() + SESSION_DAYS * DAY);
    return { token, seconds: SESSION_DAYS * 86_400 };
  }
  session(token: string | null): number | null {
    if (!token) return null;
    return (this.db.prepare('SELECT account FROM sessions WHERE token = ? AND expires > ?').get(digest(token), this.now()) as { account: number } | undefined)?.account ?? null;
  }
  closeSession(token: string) { this.db.prepare('DELETE FROM sessions WHERE token = ?').run(digest(token)); }

  /* ---------- Tokens and progress ---------- */
  /** Charges idle compute up to now. Reading twice never charges twice. */
  private settle(id: number): number {
    const a = this.db.prepare('SELECT tokens, last_match, idle_base, idle_charged FROM accounts WHERE id = ?').get(id) as { tokens: number; last_match: number; idle_base: number; idle_charged: number } | undefined;
    if (!a) return 0;
    const due = Math.min(a.tokens, Math.max(0, idleCost(a.idle_base, a.last_match, this.now()) - a.idle_charged));
    if (due) { this.db.prepare('UPDATE accounts SET tokens = tokens - ?, idle_charged = idle_charged + ? WHERE id = ?').run(due, due, id); this.onIdle(due); }
    return due;
  }
  /** Marks the account as active: the idle clock starts over from what it has now. */
  private touch(id: number) { this.db.prepare('UPDATE accounts SET last_match = ?, idle_base = tokens, idle_charged = 0 WHERE id = ?').run(this.now(), id); }

  /** Takes tokens to bring into a match. All or nothing. */
  bring(id: number, tokens: number): boolean {
    return transaction(this.db, () => {
      this.settle(id);
      const ok = tokens === 0 || this.db.prepare('UPDATE accounts SET tokens = tokens - ? WHERE id = ? AND tokens >= ?').run(tokens, id, tokens).changes === 1;
      if (ok) this.touch(id);
      return ok;
    });
  }

  /** Gives back tokens taken for a match that does not count. */
  refund(id: number, tokens: number) { this.db.prepare('UPDATE accounts SET tokens = tokens + ? WHERE id = ?').run(tokens, id); this.touch(id); }

  private discover(id: number, item: string) { return this.db.prepare('INSERT OR IGNORE INTO collection VALUES (?, ?, ?)').run(id, item, this.now()).changes === 1; }
  collection(id: number): Set<string> { return new Set((this.db.prepare('SELECT item FROM collection WHERE account = ? ORDER BY since').all(id) as { item: string }[]).map((r) => r.item)); }
  protectedWeapon(id: number, weapon: WeaponId) { return this.db.prepare('SELECT skin FROM protected WHERE account = ? AND weapon = ? AND until > ?').get(id, weapon, this.now()) as { skin: WeaponSkin } | undefined; }

  /** Saves what happened in one life. `tokens` is what reached the cloud. */
  record(id: number, { life, ending, tokens }: Outcome) {
    transaction(this.db, () => {
      if (!this.nameOf(id)) return;
      this.settle(id);
      if (tokens > 0) this.db.prepare('UPDATE accounts SET tokens = tokens + ? WHERE id = ?').run(tokens, id);
      this.touch(id);
      for (const item of life.held) this.discover(id, item);
      const weapon = this.db.prepare('INSERT INTO weapon_stats VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET seconds = seconds + excluded.seconds, kills = kills + excluded.kills, deaths = deaths + excluded.deaths');
      for (const [w, s] of Object.entries(life.weapons)) weapon.run(id, w, s.seconds, s.kills, s.deaths);
      const add = this.db.prepare('INSERT INTO totals VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = value + excluded.value');
      const sums: Record<string, number> = { matches: 1, seconds: life.seconds, kills: life.kills, metres: Math.round(life.metres), pacts: life.pacts, deaths: ending === 'deleted' ? 1 : 0, uploads: ending === 'uploaded' ? 1 : 0, tokens_uploaded: tokens };
      for (const [bug, n] of Object.entries(life.bugs)) sums[`bug_${bug}`] = n;
      for (const [k, v] of Object.entries(sums)) if (v) add.run(id, k, v);
      this.db.prepare('INSERT INTO totals VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = max(value, excluded.value)').run(id, 'best_upload', tokens);
    });
  }

  setLook(id: number, look: unknown) { this.db.prepare('UPDATE accounts SET look = ? WHERE id = ?').run(JSON.stringify(cleanLook(look)), id); }

  profile(id: number): Profile | null {
    const idle = transaction(this.db, () => this.settle(id));
    const a = this.db.prepare('SELECT name, tokens, look, created FROM accounts WHERE id = ?').get(id) as { name: string; tokens: number; look: string; created: number } | undefined;
    if (!a) return null;
    const { n } = this.db.prepare('SELECT count(*) AS n FROM accounts WHERE tokens > ?').get(a.tokens) as { n: number };
    return {
      name: a.name, tokens: a.tokens, look: cleanLook(JSON.parse(a.look)), rank: n + 1, created: a.created, idle,
      weapons: (this.db.prepare('SELECT weapon AS id, seconds, kills, deaths FROM weapon_stats WHERE account = ? ORDER BY seconds DESC').all(id) as Profile['weapons']).filter((w) => w.id in WEAPONS).map((w) => ({ ...w })),
      collection: [...this.collection(id)],
      totals: Object.fromEntries((this.db.prepare('SELECT stat, value FROM totals WHERE account = ?').all(id) as { stat: string; value: number }[]).map((t) => [t.stat, t.value])),
      protected: (this.db.prepare('SELECT weapon, skin, until FROM protected WHERE account = ? AND until > ?').all(id, this.now()) as Profile['protected']).map((p) => ({ ...p })),
    };
  }

  /** The richest accounts. Idle compute is charged as each account is read, so a long absence may lag behind here. */
  richest(n = 20): { name: string; tokens: number }[] { return (this.db.prepare('SELECT name, tokens FROM accounts WHERE tokens > 0 ORDER BY tokens DESC, id LIMIT ?').all(n) as { name: string; tokens: number }[]).map((r) => ({ ...r })); }
}

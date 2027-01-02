import type { DatabaseSync } from 'node:sqlite';
import { CLAIM_MINUTES, hasSupplies, noSupplies, type AbilityId, type Held, type Life, type Supplies, type Worn } from '@bitlets/shared';
import { digest } from './passwords.ts';

const LIFE_MS = CLAIM_MINUTES * 60_000;
/** What a guest took to the cloud, and the life in which it did. */
export interface Haul { tokens: number; life: Life; /** The weapon it had in its hands and the ability it had found, if they can be stored. */ weapon: Held | null; ability: AbilityId | null; armor: Worn | null; supplies: Supplies }

/**
 * Hauls of guests, waiting for an account. They are in the database because the server may stop with people inside. Nothing here says whose they are: the only copy of the
 * token is in the guest's browser, so reading the database is no use for taking one.
 */
export class Claims {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /** Keeps only what an account would get. What was brought in is always zero for a guest. */
  keep(token: string, { tokens, weapon, ability, armor, supplies, life: { seconds, kills, handed, won, refund, mk, spare, metres, pacts, bugs, weapons, held, round, caught } }: Haul) {
    this.db.prepare('INSERT INTO claims (token, expires, haul) VALUES (?, ?, ?)').run(digest(token), this.now() + LIFE_MS, JSON.stringify({ tokens, seconds, kills, handed, won, refund, mk, spare, metres, pacts, bugs, weapons, round, caught, held: [...held], ...(weapon ? { weapon } : {}), ...(ability ? { ability } : {}), ...(armor ? { armor } : {}), ...(hasSupplies(supplies) ? { supplies } : {}) }));
  }
  private read(sql: string, token: unknown): Haul | null {
    const row = typeof token === 'string' ? this.db.prepare(sql).get(digest(token), this.now()) as { haul: string } | undefined : undefined; if (!row) return null;
    const { tokens, held, weapon, ability, armor, supplies, ...life } = JSON.parse(row.haul) as { tokens: number; held: string[]; weapon?: Held; ability?: AbilityId; armor?: Worn; supplies?: Supplies } & Omit<Life, 'brought' | 'gear' | 'packed' | 'sold' | 'held'>;
    return { tokens, weapon: weapon ?? null, ability: ability ?? null, armor: armor ?? null, supplies: supplies ?? noSupplies(), life: { ...life, brought: 0, gear: 0, packed: 0, sold: 0, held: new Set(held) } };
  }
  find(token: unknown) { return this.read('SELECT haul FROM claims WHERE token = ? AND expires > ?', token); }
  /** Whoever asks first gets it, and nobody after. Call it in the transaction that gives it to an account, so that it cannot get lost in between. */
  take(token: unknown) { return this.read('DELETE FROM claims WHERE token = ? AND expires > ? RETURNING haul', token); }

  /** For when the server starts: nobody could create an account while it was stopped, so the time counts again from now. */
  startOver() { this.db.prepare('UPDATE claims SET expires = ?').run(this.now() + LIFE_MS); }
  forgetExpired() { this.db.prepare('DELETE FROM claims WHERE expires <= ?').run(this.now()); }
}

import type { DatabaseSync } from 'node:sqlite';
import { NO_BENCH, TRAIT_IDS, isTrait, type BenchAsk, type BenchState } from '@bitlets/shared';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** What a request asks for, with nothing in it but what the rules know. */
export function readBenchAsk(v: unknown): BenchAsk | 'bad_request' {
  if (!isRecord(v) || !Number.isSafeInteger(v.id)) return 'bad_request'; const id = v.id as number; return v.b === 'learn' ? { b: 'learn', id } : v.b === 'put' && isTrait(v.trait) ? { b: 'put', id, trait: v.trait } : 'bad_request';
}

/**
 * What the workbench of each account knows and when it last put a trait on a weapon. It is not in the plot: the bench can be sold and bought again, and neither forgets what was learned nor skips the wait. Call
 * everything in a transaction.
 */
export class Benches {
  private db: DatabaseSync;
  constructor(db: DatabaseSync) { this.db = db; }

  of(account: number): BenchState {
    const row = this.db.prepare('SELECT traits, used FROM benches WHERE account = ?').get(account) as { traits: string; used: number | null } | undefined; if (!row) return NO_BENCH;
    // One that is not in the game any more counts for nothing.
    const known = row.traits.split(' '); return { traits: TRAIT_IDS.filter((t) => known.includes(t)), used: row.used };
  }
  save(account: number, { traits, used }: BenchState) { this.db.prepare('INSERT INTO benches (account, traits, used) VALUES (?1, ?2, ?3) ON CONFLICT (account) DO UPDATE SET traits = ?2, used = ?3').run(account, traits.join(' '), used); }
}

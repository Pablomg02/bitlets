import { newToken } from './passwords.ts';

const LIFE_MS = 5 * 60_000, MAX_FAILURES = 5;
interface Ticket { account: number; /** How many times the password had changed by then. */ password: number; /** Whether they asked to stay signed in, next to the password. */ keep: boolean; expires: number; failures: number }

/** Proof of a correct password, for the time it takes to type the code. In memory: after a restart people type the password again. */
export class Tickets {
  private open = new Map<string, Ticket>(); private now: () => number;
  constructor(now: () => number) { this.now = now; }

  issue(account: number, password: number, keep: boolean): string {
    const now = this.now(), ticket = newToken();
    for (const [k, t] of this.open) if (t.expires <= now) this.open.delete(k);
    this.open.set(ticket, { account, password, keep, expires: now + LIFE_MS, failures: 0 });
    return ticket;
  }
  find(ticket: unknown): Ticket | null { const t = typeof ticket === 'string' ? this.open.get(ticket) : undefined; return t && t.expires > this.now() ? t : null; }
  use(ticket: unknown) { this.open.delete(ticket as string); }
  fail(ticket: unknown) { const t = this.find(ticket); if (t && ++t.failures >= MAX_FAILURES) this.use(ticket); }
}

import { Fleeting } from '../fleeting.ts';
import { newToken } from './passwords.ts';

const LIFE_MS = 5 * 60_000, MAX_FAILURES = 5;
interface Ticket { account: number; /** How many times the password had changed by then. */ password: number; /** Whether they asked to stay signed in, next to the password. */ keep: boolean; failures: number }

/** Proof of a correct password, for the time it takes to type the code. In memory: after a restart people type the password again. */
export class Tickets {
  private open: Fleeting<unknown, Ticket>;
  constructor(now: () => number) { this.open = new Fleeting(LIFE_MS, now); }

  issue(account: number, password: number, keep: boolean): string { const ticket = newToken(); this.open.set(ticket, { account, password, keep, failures: 0 }); return ticket; }
  find(ticket: unknown): Ticket | null { return this.open.get(ticket) ?? null; }
  /** Whether someone has typed the password of that account and is about to type the code. */
  has(account: number) { return this.open.some((t) => t.account === account); }
  use(ticket: unknown) { this.open.delete(ticket); }
  fail(ticket: unknown) { const t = this.find(ticket); if (t && ++t.failures >= MAX_FAILURES) this.use(ticket); }
}

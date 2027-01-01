import { Fleeting } from '../fleeting.ts';
import { networksOf } from './request.ts';

/**
 * How much each network around an address may do: so much the address itself and, over IPv6, four times more the /56 it is in and sixteen the /48. One person can have
 * either whole, and would count as 256 or 65,536 people. But they may also belong to a phone company, with thousands of customers in each, so they cannot count as one.
 */
export const shares = (address: string, limit: number, room = 4) => networksOf(address).map((net, i) => ({ net, most: limit * room ** i }));

/** Allows `limit` tries per window for each address and each `what`. An address is forgotten as soon as its window ends. */
export class Limiter {
  private tries: Fleeting<string, { n: number }>; private limit: number; private room: number;
  constructor(limit: number, ms: number, now: () => number, room = 4) { this.limit = limit; this.room = room; this.tries = new Fleeting(ms, now); }
  /** Keys it remembers. */
  get size() { return this.tries.size; }
  private of(address: string, what: string) { return shares(address, this.limit, this.room).map(({ net, most }) => { const key = `${net} ${what}`; return { key, most, t: this.tries.get(key) }; }); }
  ok(address: string, what = ''): boolean {
    const all = this.of(address, what);
    // What is refused does not count anywhere. Otherwise a single address that insists would use up what its neighbours have, and a flood would fill the memory.
    if (all.some(({ t, most }) => t !== undefined && t.n >= most)) return false;
    for (const { key, t } of all) if (t) t.n++; else this.tries.set(key, { n: 1 });
    return true;
  }
  /** Takes back a try that turned out not to count. */
  undo(address: string, what = '') { for (const { t } of this.of(address, what)) if (t && t.n > 0) t.n--; }
  /** How much of what it may do has been done, from 0 to 1. */
  used(address: string, what = ''): number { return Math.max(...this.of(address, what).map(({ t, most }) => Math.min(1, (t?.n ?? 0) / most))); }
}

/** Allows each address to have `limit` of something at once, such as open connections. */
export class Places {
  private taken = new Map<string, number>(); private limit: number; private room: number;
  constructor(limit: number, room = 4) { this.limit = limit; this.room = room; }
  take(address: string, n = 1): boolean {
    const all = shares(address, this.limit, this.room); if (all.some(({ net, most }) => (this.taken.get(net) ?? 0) + n > most)) return false;
    for (const { net } of all) this.taken.set(net, (this.taken.get(net) ?? 0) + n);
    return true;
  }
  leave(address: string, n = 1) { for (const net of networksOf(address)) { const left = (this.taken.get(net) ?? 0) - n; if (left > 0) this.taken.set(net, left); else this.taken.delete(net); } }
}

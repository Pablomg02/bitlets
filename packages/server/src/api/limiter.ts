import { Fleeting } from '../fleeting.ts';

/** Allows `limit` tries per window for each key. The keys are addresses, so each is forgotten as soon as its window ends. */
export class Limiter {
  private tries: Fleeting<string, { n: number }>; private limit: number;
  constructor(limit: number, ms: number, now: () => number) { this.limit = limit; this.tries = new Fleeting(ms, now); }
  /** Keys it remembers. */
  get size() { return this.tries.size; }
  ok(key: string): boolean {
    const t = this.tries.get(key); if (!t) { this.tries.set(key, { n: 1 }); return true; }
    return ++t.n <= this.limit;
  }
  /** Takes back a try that turned out not to count. */
  undo(key: string) { const t = this.tries.get(key); if (t) t.n--; }
}

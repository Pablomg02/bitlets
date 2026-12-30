/** Allows `limit` tries per window for each key. */
export class Limiter {
  private hits = new Map<string, { n: number; until: number }>();
  private limit: number; private ms: number; private now: () => number;
  constructor(limit: number, ms: number, now: () => number) { this.limit = limit; this.ms = ms; this.now = now; }
  ok(key: string): boolean {
    const now = this.now(), h = this.hits.get(key);
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.until < now) this.hits.delete(k);
    if (!h || h.until < now) { this.hits.set(key, { n: 1, until: now + this.ms }); return true; }
    return ++h.n <= this.limit;
  }
  /** Takes back a try that turned out not to count. */
  undo(key: string) { const h = this.hits.get(key); if (h) h.n--; }
}

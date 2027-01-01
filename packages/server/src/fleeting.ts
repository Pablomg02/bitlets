/** How late an entry may go, so a busy map does not wake up for every single one. */
const PATIENCE_MS = 1000;
/** Entries let go at a time, and the pause between times: a flood of addresses that expires at once must not hold up the matches. */
const AT_ONCE = 5000, BREATH_MS = 20;

/**
 * A map in memory that lets go of each entry when its time is up, also if nobody asks again. It is for things about people that are only needed for a while, such
 * as addresses. Every entry lasts the same, so the first is always the next to go and there is never a need to look at all of them.
 */
export class Fleeting<K, T> {
  private entries = new Map<K, { value: T; until: number }>(); private timer: NodeJS.Timeout | null = null;
  private ms: number; private now: () => number; private most: number;
  /** With more than `most`, the oldest go. */
  constructor(ms: number, now: () => number, most = Infinity) { this.ms = ms; this.now = now; this.most = most; }

  get size() { return this.entries.size; }
  get(key: K): T | undefined { const e = this.entries.get(key); return e && e.until > this.now() ? e.value : undefined; }
  /** Its time starts again, and it goes to the end of the queue. */
  set(key: K, value: T) { this.entries.delete(key); this.entries.set(key, { value, until: this.now() + this.ms }); if (this.entries.size > this.most) this.entries.delete(this.entries.keys().next().value!); this.wait(this.ms); }
  keys() { return [...this.entries.keys()]; }
  delete(key: K) { this.entries.delete(key); }
  some(test: (value: T) => boolean) { const now = this.now(); for (const e of this.entries.values()) if (e.until > now && test(e.value)) return true; return false; }

  /** There is one timer at most. It does not keep the process running. */
  private wait(ms: number) { this.timer ??= setTimeout(() => { this.timer = null; this.sweep(); }, ms).unref(); }
  private sweep() {
    const now = this.now(); let n = 0;
    for (const [k, e] of this.entries) {
      if (e.until > now) { this.wait(Math.min(this.ms, Math.max(PATIENCE_MS, e.until - now))); return; }
      if (n++ === AT_ONCE) { this.wait(BREATH_MS); return; }
      this.entries.delete(k);
    }
  }
}

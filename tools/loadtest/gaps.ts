/** Count gaps at the precision of the report. Rounding preserves order, so the same samples decide the percentiles. */
export class Gaps {
  private counts = new Map<number, number>();
  private total = 0;

  add(ms: number) {
    const tenths = ms * 10, nearest = Math.round(tenths);
    // Multiplication can land exactly on a half even just below it. Use the report's decimal rounding then.
    const gap = nearest - tenths === 0.5 ? Number(ms.toFixed(1)) : nearest / 10;
    this.counts.set(gap, (this.counts.get(gap) ?? 0) + 1);
    this.total++;
  }

  report() {
    const sorted = [...this.counts].sort(([a], [b]) => a - b);
    const percentile = (p: number) => {
      let index = Math.floor(this.total * p);
      for (const [gap, count] of sorted) { if (index < count) return gap; index -= count; }
      return Infinity;
    };
    return { p95: percentile(0.95), p99: percentile(0.99), worst: sorted.at(-1)?.[0] ?? Infinity };
  }
}

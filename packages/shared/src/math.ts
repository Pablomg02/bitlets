export const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Signed difference from angle `a` to angle `b`, between -PI and PI. */
export const angleTo = (a: number, b: number) => ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

/** Seeded generator (mulberry32): same seed, same numbers, on every machine. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed | 0; }
  next = (): number => {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  range(lo: number, hi: number) { return lo + this.next() * (hi - lo); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]!; }
  chance(p: number) { return this.next() < p; }
}

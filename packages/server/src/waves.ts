import { randomInt, randomUUID } from 'node:crypto';
import { Defence, MOST_TICKS, TICK_LETTERS, TICK_RATE, stillBroken, wavesDay, yardPlan, type Plot, type WaveState, type YardPlan } from '@bitlets/shared';
import { Fleeting } from './fleeting.ts';
import type { Judge } from './judge.ts';

/** A round that somebody has started: what it takes to play it, here and there. */
export interface Siege { id: string; seed: number; plan: YardPlan; broken: readonly number[] }
/** How a round ends: the waves that it held out against, what broke and the day on which it started. */
export interface Held { held: number; broken: readonly number[]; day: number }
type Ended = Held | 'no_round' | 'slow_down';
/** Milliseconds more than the longest round in which one can arrive: a phone may have been in a pocket meanwhile. And how much before its time, because pages are never exactly on time. */
const LATE = 15 * 60_000, EARLY = 2000, LASTS = (MOST_TICKS / TICK_RATE) * 1000;
/** Those that can wait at once to be played again. They are longer than those of the firing range, which go in the same line. */
const WAITING = 3;
/** Rounds that can be open at once. Each one keeps the plot as it was. */
const OPEN = 2000;
/** What the letters of the longest round take, and some room for the rest of the request. */
export const WAVES_BODY = MOST_TICKS * TICK_LETTERS + 1024;

/**
 * The plots that are being defended in the browsers. The server gives the seed and remembers the plot as it was, so nobody can defend one that they do not have nor send the same round twice. As with the firing range, it plays
 * what was pressed again and never asks the page. They are only in memory: if the server stops, that round does not count.
 */
export class WaveRounds {
  private judge: Judge; private now: () => number; private era: () => number; private open: Fleeting<number, Siege & { at: number; era: number }>; private waiting = 0;
  /** The last one of each account, for a page that has not heard the answer and asks again. `off` is when what it was going to be kept with has been deleted. */
  private ended: Fleeting<number, { id: string; how: Promise<Ended>; era: number; off: boolean }>;
  /** `era` counts the times that everybody has started over. */
  constructor(judge: Judge, now: () => number, era: () => number = () => 0) { this.judge = judge; this.now = now; this.era = era; this.open = new Fleeting(LASTS + LATE, now, OPEN); this.ended = new Fleeting(5 * 60_000, now); }

  /** Each account has one at most: starting another forgets the one before. */
  start(account: number, plot: Plot, { broken }: WaveState): Siege { const s: Siege = { id: randomUUID(), seed: randomInt(2 ** 31), plan: yardPlan(plot), broken: stillBroken(plot, broken) }; this.open.set(account, { ...s, at: this.now(), era: this.era() }); return s; }
  /** How a round went. It ends where the tape does, because anybody can leave when they like. With `slow_down` it is still open, so it can be sent again in a moment. */
  async finish(account: number, id: unknown, tape: unknown): Promise<Ended> {
    const before = this.ended.get(account); if (before && before.id === id) return this.still(before);
    const s = this.open.get(account); if (!s || s.id !== id || s.era !== this.era() || typeof tape !== 'string' || !tape.length || tape.length % TICK_LETTERS) return 'no_round';
    const leaves = tape.length / TICK_LETTERS; if (leaves > MOST_TICKS || this.now() - s.at < (leaves / TICK_RATE) * 1000 - EARLY) return 'no_round';
    if (this.judge.busy || this.waiting >= WAITING) return 'slow_down'; this.open.delete(account); this.waiting++;
    const how = this.judge.play(() => new Defence({ seed: s.seed, plan: s.plan, broken: s.broken, leaves }), tape).then((g): Ended => (g ? { held: g.held, broken: g.broken, day: wavesDay(s.at) } : 'no_round')).finally(() => { this.waiting--; });
    const last = { id: s.id, how, era: s.era, off: false }; this.ended.set(account, last); return this.still(last);
  }
  /** Anything may have happened to the account while it was being played again. */
  private async still(r: { how: Promise<Ended>; era: number; off: boolean }): Promise<Ended> { const how = await r.how; return r.off || r.era !== this.era() ? 'no_round' : how; }
  /** The account has started over, or has gone: what it has played does not come back. */
  forget(account: number) { this.open.delete(account); const last = this.ended.get(account); if (last) last.off = true; this.ended.delete(account); }
}

import { randomInt, randomUUID } from 'node:crypto';
import { RANGE, ROUND_TICKS, Range, TICK_LETTERS, rangeWeapon, weekOf, type RangeWeapon } from '@bitlets/shared';
import { Fleeting } from './fleeting.ts';
import { Judge } from './judge.ts';

/** A round of the firing range that somebody has started. */
export interface Round { id: string; seed: number; week: number; weapon: RangeWeapon }
const LASTS = (RANGE.ready + RANGE.seconds) * 1000;
/** `off` is when what it was going to be kept with has been deleted. */
interface Judged { id: string; how: Promise<Ended>; era: number; off: boolean }
type Ended = { points: number; week: number } | 'no_round' | 'slow_down';
/** What the letters of a round take, and some room for the rest of the request. */
export const ROUND_BODY = ROUND_TICKS * TICK_LETTERS + 1024;

/**
 * The rounds that are being played in the browsers. The server gives the seed and remembers when, so nobody can send one that they have had time to prepare, nor the same one twice. They are only in memory: if
 * the server stops, that round does not count.
 */
export class Rounds {
  readonly judge = new Judge(); private now: () => number; private era: () => number; private open: Fleeting<number, Round & { at: number; era: number }>; /** The last one of each account, for a page that has not heard the answer and asks again. */ private ended: Fleeting<number, Judged>;
  /** `era` counts the times that everybody has started over: a round from before says nothing any more. */
  constructor(now: () => number, era: () => number = () => 0) { this.now = now; this.era = era; this.open = new Fleeting(LASTS + RANGE.late, now); this.ended = new Fleeting(LASTS, now); }
  /** Each account has one at most: starting another forgets the one before. */
  start(account: number): Round { const week = weekOf(this.now()), round: Round = { id: randomUUID(), seed: randomInt(2 ** 31), week, weapon: rangeWeapon(week) }; this.open.set(account, { ...round, at: this.now(), era: this.era() }); return round; }
  /** How many points a round comes to, and its week. With `slow_down` it is still open, so it can be sent again in a moment. */
  async finish(account: number, id: unknown, tape: unknown): Promise<Ended> {
    const before = this.ended.get(account); if (before && before.id === id) return this.still(before);
    const round = this.open.get(account); if (!round || round.id !== id || round.era !== this.era() || typeof tape !== 'string' || tape.length !== ROUND_TICKS * TICK_LETTERS || this.now() - round.at < LASTS - RANGE.early) return 'no_round';
    if (this.judge.busy) return 'slow_down'; this.open.delete(account);
    const how = this.judge.play(() => new Range({ seed: round.seed, weapon: round.weapon, timed: true }), tape).then((game): Ended => (game ? { points: game.points, week: round.week } : 'no_round')); const judged: Judged = { id: round.id, how, era: round.era, off: false }; this.ended.set(account, judged); return this.still(judged);
  }
  /** Anything may have happened to the account while it was being played again. */
  private async still(r: Judged): Promise<Ended> { const how = await r.how; return r.off || r.era !== this.era() ? 'no_round' : how; }
  /** The account has started over, or has gone: what it has played does not come back. */
  forget(account: number) { this.open.delete(account); const last = this.ended.get(account); if (last) last.off = true; this.ended.delete(account); }
}

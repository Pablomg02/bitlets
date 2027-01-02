import { Lens, PRESS, RANGE, Range, SNAPSHOT_RATE, TARGETS, TICK_RATE, packTick, unpackTick, type RangeOptions } from '@bitlets/shared';
import { Match, type Controls } from '../net/match.ts';

const STEP = 1 / TICK_RATE, EVERY = TICK_RATE / SNAPSHOT_RATE;
/** What has been won where a target was. */
export interface Won { x: number; y: number; points: number; age: number }

/**
 * A round of the firing range, or practice, in this browser. It is a real match with its rules, drawn like any other, and it writes down what is pressed on each step: that is all that the server needs to see the same.
 */
export class Shots {
  readonly game: Range; readonly match: Match; readonly won: Won[] = []; tape = '';
  private ticks = 0;
  constructor(o: RangeOptions) {
    this.game = new Range(o); this.match = new Match(this.game.me.id, true);
    // What is drawn is always a little in the past, so there has to be some.
    for (const n of [-EVERY * 4, 0]) this.show(n);
  }
  /** By its own clock, which stops while nobody draws it. */
  get time() { return this.ticks * STEP; }
  /** Each target takes the place of another one, so who is who is always told again. */
  private show(n: number) { const { sim, me } = this.game; this.match.receive(new Lens(sim).snapshot(me, me, n, this.ticks, new Set(), false), n * STEP); }
  tick(c: Controls) {
    const { game } = this; if (game.over) return; const step = packTick({ ...c, press: c.press | (c.fire ? PRESS.fire : 0) }), q = unpackTick(step, 0)!, [x, y, a, press] = game.allow(q), before = game.points; if (game.timed) this.tape += step;
    this.match.tick({ mx: x / 100, my: y / 100, a: a / 100, fire: !!(press & PRESS.fire), press: press & ~PRESS.fire }); game.tick(q); this.ticks++;
    // More than one may fall with a single shot.
    if (game.points > before) for (const o of game.targets) if (o.bit.gone && o.left === RANGE.pause) this.won.push({ x: o.bit.x, y: o.bit.y, points: TARGETS[o.kind].points, age: 0 });
    for (const w of this.won) w.age += STEP; while (this.won[0] && this.won[0].age > 0.9) this.won.shift();
    if (this.ticks % EVERY === 0) this.show(this.ticks);
  }
}

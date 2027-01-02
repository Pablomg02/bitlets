import { Defence, Lens, PRESS, SNAPSHOT_RATE, TICK_RATE, packTick, unpackTick, type DefenceOptions, type Post } from '@bitlets/shared';
import { Match, type Controls } from '../net/match.ts';
import type { Aim } from './things.ts';

const STEP = 1 / TICK_RATE, EVERY = TICK_RATE / SNAPSHOT_RATE;

/**
 * A round against the waves, in this browser. As in the firing range, it is a match with its rules, seen like any other, and it writes down what is pressed on each step: that is all that the server needs to see the same.
 */
export class Siege {
  readonly game: Defence; readonly match: Match; /** Where each turret looks, by the number of its thing. */ readonly aims = new Map<number, Aim>();
  private steps: string[] = []; private posts: Map<number, Post>; private known = new Set<number>();
  constructor(o: DefenceOptions) {
    this.game = new Defence(o); this.match = new Match(this.game.me.id, true, this.game.yard); this.posts = new Map(this.game.posts.map((p) => [p.bit.id, p]));
    // What is drawn is always a little in the past, so there has to be some.
    for (const n of [-EVERY * 4, 0]) this.show(n);
  }
  get tape() { return this.steps.join(''); }
  private show(n: number) { const { sim, me } = this.game; this.match.receive(new Lens(sim).snapshot(me, me, n, this.game.ticks, this.known, false), n * STEP); /* Nobody needs to be told where their own turrets are. */ this.match.friends = []; }
  tick(c: Controls) {
    const { game } = this; if (game.over) return; const step = packTick({ ...c, press: c.press | (c.fire ? PRESS.fire : 0) }), q = unpackTick(step, 0)!, [x, y, a, press] = q; this.steps.push(step);
    this.match.tick({ mx: x / 100, my: y / 100, a: a / 100, fire: !!(press & PRESS.fire), press: press & ~PRESS.fire }); game.tick(q); if (game.ticks % EVERY === 0) this.show(game.ticks);
  }
  /** What there is to draw, `debt` seconds after the last step. What is built is part of the plot and not of who is in it. */
  update(debt: number, dt: number) {
    const { match, game } = this; match.update(game.ticks * STEP + debt, dt, debt / STEP); const { scene } = match;
    scene.bits = scene.bits.filter((b) => { const p = this.posts.get(b.id); if (!p) return true; if (p.kind !== 'captcha') this.aims.set(p.id, { a: b.a, kick: b.recoil }); return false; }); for (const m of scene.bugs) m.hp = game.healthLeft(m.id);
  }
}

import { Lens, SNAPSHOT_RATE, Sim, TICK_RATE, type Bit, type Look } from '@bitlets/shared';
import { Match } from './net/match.ts';

/** The island behind the menu: a match between bots that runs in this browser and is drawn like any other. */
export class Attract {
  readonly match: Match;
  private sim: Sim; private star: Bit; private known = new Set<number>(); private ticks = 0; private debt = 0;

  constructor(look: Look) {
    this.sim = new Sim({ seed: Math.floor(Math.random() * 2 ** 31) });
    this.star = this.sim.spawn({ name: '', look, bot: 'normal' }); this.star.brain!.temper = 0; Object.assign(this.star, { x: 2720, y: 5000 });
    this.sim.fillWithBots(40, true); this.match = new Match(this.star.id, false);
  }
  /** The bit the camera follows wears what the player chooses. */
  dress(look: Look) { this.star.look = look; this.known.delete(this.star.id); }
  /** It goes by its own clock, which stops while nobody draws it: with the one on the wall, what is drawn would run ahead of the match after a visit to the plot. */
  update(dt: number) {
    const step = 1 / TICK_RATE; this.debt = Math.min(this.debt + dt, step * 6);
    for (; this.debt >= step; this.debt -= step) {
      this.sim.step(step);
      if (++this.ticks % (TICK_RATE / SNAPSHOT_RATE) === 0) this.match.receive(new Lens(this.sim).snapshot(this.star, this.star, this.ticks, 0, this.known, this.ticks % 30 === 0), this.ticks * step);
    }
    this.match.update(this.ticks * step + this.debt, dt, 1);
  }
}

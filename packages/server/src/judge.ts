import { setTimeout as pause } from 'node:timers/promises';
import { TICK_LETTERS, unpackTick, type Playable } from '@bitlets/shared';

/** Milliseconds of work at a time, in the thread of the matches, and of rest until the next. However many wait, it never takes more than this part of the time. */
const SLICE_MS = 2, REST_MS = 15;
/** Those that can wait for their turn. */
const WAITING = 12;

/**
 * Plays again what somebody has played alone in their browser, from what they pressed, to see how it went. The page is never asked. One at a time and in small pieces, so that the matches do not notice.
 * Whatever is played this way has to end by itself: that is what limits how long a tape can be.
 */
export class Judge {
  private line: Promise<unknown> = Promise.resolve(); private waiting = 0; private stopped = false;
  get busy() { return this.waiting >= WAITING; }
  /** How it ends, or null if the tape is not one of this game from the beginning to the end. Ask `busy` first. */
  play<T extends Playable>(start: () => T, tape: string): Promise<T | null> {
    this.waiting++; const mine = this.line.then(() => this.again(start, tape)).finally(() => { this.waiting--; }); this.line = mine.catch(() => {}); return mine;
  }
  private async again<T extends Playable>(start: () => T, tape: string): Promise<T | null> {
    // Starting takes about as long as a piece.
    await pause(REST_MS); if (this.stopped || tape.length % TICK_LETTERS) return null; const game = start(), ticks = tape.length / TICK_LETTERS;
    for (let i = 0; i < ticks; ) {
      await pause(REST_MS); if (this.stopped) return null;
      for (const end = performance.now() + SLICE_MS; i < ticks && performance.now() < end; i++) { const q = game.over ? null : unpackTick(tape, i); if (!q) return null; game.tick(q); }
    }
    return game.over ? game : null;
  }
  /** The server is closing. */
  stop() { this.stopped = true; }
}

/** The part of the history of the browser that this needs, for tests to have one without a browser. */
export interface Past { /** What was kept with the page that is in front. */ readonly state: unknown; pushState(state: unknown, unused: string): void; replaceState(state: unknown, unused: string, url: string): void; go(pages: number): void }

/** How many times in a row one can go back without touching anything else in between. */
const SPARE = 3;

/**
 * The way back of a phone: the button, or the finger from the edge, which the left thumb does without meaning to. Nothing here has an address of its own, so it would leave the game in the middle
 * of a match. While there is something open, a few more pages in the history take those steps back, and each one closes the last thing that was opened.
 *
 * Chrome skips the pages that are added without anybody having touched the game since the last time that they went back, and all the others of the game with them. So they are only added after a touch,
 * and there are several for whoever goes back again at once.
 */
export class Back {
  private past: Past; private within: () => boolean; private close: () => void; private address: () => string; private touched = false; private depth: number; /** What the address says now: the pages before may have an older one. */ private at: string;
  constructor(past: Past, address: () => string, within: () => boolean, close: () => void) { this.past = past; this.address = address; this.within = within; this.close = close; this.depth = this.there; this.at = address(); }
  /** How many of those pages are under the one in front, and it. It is still so after loading it again. */
  private get there() { const n = (this.past.state as { within?: unknown } | null)?.within; return typeof n === 'number' ? n : 0; }
  /** They have touched the page, or pressed a key. */
  touch() { this.touched = true; this.tick(); }
  /** To be called now and then, because a match may begin long after the last touch. */
  tick() { this.at = this.address(); if (this.touched && this.within()) while (this.depth < SPARE) this.past.pushState({ within: ++this.depth }, ''); }
  /** They have gone to another of the pages, which is nearly always back. */
  gone() {
    const before = this.depth; this.depth = this.there; this.past.replaceState(this.past.state, '', this.at); if (this.depth >= before) return; this.touched = false;
    // With nothing open there is nothing left to take a step back from: the next one leaves.
    if (this.within()) { this.close(); this.at = this.address(); } else if (this.depth) this.past.go(-this.depth);
  }
}

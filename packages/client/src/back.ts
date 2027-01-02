/** The part of the history of the browser that this needs, for tests to have one without a browser. */
export interface Past { /** What was kept with the page that is in front. */ readonly state: unknown; pushState(state: unknown, unused: string): void; replaceState(state: unknown, unused: string, url: string): void }

/**
 * The way back of a phone: the button, or the finger from the edge, which the left thumb does without meaning to. Nothing here has an address of its own, so it would leave the game in the middle
 * of a match. While there is something open, one more page in the history takes that step back, and what closes is the last thing that was opened.
 */
export class Back {
  private past: Past; private within: () => boolean; private close: () => void; private address: () => string; /** What the address says now: the page before may have an older one. */ private at = '';
  constructor(past: Past, address: () => string, within: () => boolean, close: () => void) { this.past = past; this.address = address; this.within = within; this.close = close; }
  /** Whether the page in front is the one that is there to be left. It is still so after loading it again. */
  private get guarded() { return (this.past.state as { within?: boolean } | null)?.within === true; }
  /** To be called now and then. It does not take the extra page away when everything is closed: going back is not instant, and something else may have been opened meanwhile. */
  tick() { this.at = this.address(); if (!this.guarded && this.within()) this.past.pushState({ within: true }, ''); }
  /** They have gone back. */
  gone() { if (this.guarded) return; this.past.replaceState(null, '', this.at || this.address()); if (this.within()) this.close(); }
}

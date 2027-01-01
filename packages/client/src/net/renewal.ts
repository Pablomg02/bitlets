import { VERSION } from '@bitlets/shared';

/** What it needs from the page. */
export interface Renewing {
  /** Asks the server which version it is, or nothing if it does not answer. */
  ask(): Promise<string | undefined>;
  /** Whether the page can load again without taking anything away from whoever is looking at it. */
  free(): boolean;
  reload(): void;
}

/** In milliseconds: how often it asks while a version is coming in, and for how long after the matches end. By then the server has given up too. */
const ASK_MS = 4000, ENOUGH = 300_000;

/**
 * Another version in the server. Before, the countdown until the matches end. Afterwards, a page from before has the code of a game that is no longer there, so it loads again as soon as it is free.
 * A page that was already another version when it opened stays as it is: loading it again has just brought the same one, and it would never end.
 */
export class Renewal {
  private act: Renewing; private mine: string; private now: () => number;
  /** When the matches end, and when it asked for the last time. */
  private ends: number | null = null; private asked = -Infinity; private asking = false;
  /** The server has been of this same version since the page opened, and then of another. */
  private matched = false; private stale = false; private gone = false; /** What the server said the last time. */ private last: string | undefined;

  constructor(act: Renewing, mine = VERSION, now: () => number = Date.now) { this.act = act; this.mine = mine; this.now = now; }

  /** The server has said that the matches end after so many seconds. */
  announce(seconds: number) { this.ends = this.now() + seconds * 1000; }
  /** A match has just begun, so nothing was coming in when it did. If something is, the server says it again right after. */
  forget() { this.ends = null; }
  /** Whether a version is on its way. */
  get coming() { return this.ends !== null; }
  /** Seconds until the matches end, or null if nothing is coming. */
  get left(): number | null { return this.ends === null ? null : Math.max(0, Math.ceil((this.ends - this.now()) / 1000)); }

  /** Which version the server says that it is. One from before does not say it. */
  heard(version: string | undefined) {
    if (!version) return; const news = version !== this.last; this.last = version; if (version === this.mine) { this.matched = true; this.stale = false; return; }
    // A page that could not load again yet hears the same one over and over, and there may be another on its way.
    if (news) this.ends = null; this.stale = this.matched;
  }
  /** Asks at once, for when something makes it likely that there is another one. */
  async look(): Promise<void> {
    if (this.asking || this.stale) return; this.asking = true; this.asked = this.now();
    try { this.heard(await this.act.ask()); } finally { this.asking = false; }
  }
  /** Once a second or so. `playing` is while there is a match: then there is nothing to ask. */
  tick(playing: boolean) {
    if (this.gone || playing) return;
    if (this.stale) { if (this.act.free()) { this.gone = true; this.act.reload(); } return; }
    if (this.ends === null) return; if (this.now() - this.ends > ENOUGH) { this.ends = null; return; }
    if (this.now() - this.asked >= ASK_MS) void this.look();
  }
}

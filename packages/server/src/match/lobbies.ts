import { ELIMINATION, type BotChoice, type ServerMessage } from '@bitlets/shared';

type Said = Extract<ServerMessage, { t: 'lobby' }>;
/** Somebody who waits for an elimination to start. Nothing of theirs leaves the account until it does. */
export interface Waiter {
  readonly account: number | null; readonly address: string; readonly name: string;
  say(m: Said): void;
  /** It has to go, with the reason. */
  refuse(code: 'elsewhere' | 'updating' | 'full' | 'no_room'): void;
}
/** Where those who are going to play the same elimination wait. */
export interface Lobby {
  /** Only a private one has a code, where it was asked for from and somebody who says when to start: the first of those who wait. */
  readonly code: string | null; readonly owner: string; readonly bots: BotChoice;
  waiting: Waiter[];
  /** When it starts, for the public one, and when it would at the latest however many more come. `last` is when somebody came in, and `more` whether it waits longer since then. */
  starts: number | null; latest: number; last: number; more: boolean; /** When they were last told how it goes. */ told: number;
  /** The last time that there was somebody in it. */
  seen: number;
}
/** What starting needs from the rest of the server. Null when there is no room for another match. */
export type Start = (lobby: Lobby, who: Waiter[]) => boolean;

/** How long a private one is kept with nobody in it, nor in the match that came out of it. */
const KEPT_MS = 60_000;
/** How often those who wait hear something, so that a page knows that its connection is still good. */
const TELL_MS = 4000;

/** The waiting rooms of the eliminations. There is one for everybody and one for each private match. */
export class Lobbies {
  readonly public: Lobby = { code: null, owner: '', bots: 'mixed', waiting: [], starts: null, latest: 0, last: 0, more: false, told: 0, seen: 0 };
  readonly private = new Map<string, Lobby>();
  /** How many fit in a match, which a small server may have lowered. */ size: number = ELIMINATION.size;
  /** Seconds that the public one waits: see `ELIMINATION`. */ pace: { quiet: number; likely: number; wait: number } = ELIMINATION;
  /** Whether somebody has just finished an elimination and is still there: they often play another. */ near: () => boolean = () => false;
  /** While there are no matches, tell the server when to look at the clock again. */
  changed: () => void = () => {};
  /** When somebody last asked how many people there are, which is what the page does while they choose. Not who. */ private asked = -Infinity;
  private now: () => number; private start: Start; /** Whether the last match of a private one goes on. */ private playing: (lobby: Lobby) => boolean;
  constructor(start: Start, playing: (lobby: Lobby) => boolean, now: () => number = Date.now) { this.start = start; this.playing = playing; this.now = now; }

  private get all() { return [this.public, ...this.private.values()]; }
  /** Everybody who waits anywhere. */
  get waiting(): Waiter[] { return this.all.flatMap((l) => l.waiting); }
  open(code: string, owner: string, bots: BotChoice) { this.private.set(code, { code, owner, bots, waiting: [], starts: null, latest: 0, last: 0, more: false, told: 0, seen: this.now() }); this.changed(); }

  enter(lobby: Lobby, who: Waiter): 'full' | null {
    // Somebody with two pages is one person.
    if (who.account !== null) for (const w of this.waiting) if (w.account === who.account) { this.leave(w); w.refuse('elsewhere'); }
    if (lobby.waiting.length >= this.size) return 'full';
    const now = this.now(); lobby.waiting.push(who); lobby.seen = now;
    if (!lobby.code) {
      if (lobby.starts === null) lobby.latest = now + this.pace.wait * 1000;
      lobby.last = now; this.expect(lobby, this.near());
      if (lobby.waiting.length >= this.size) lobby.starts = now;
    }
    this.tell(lobby); this.changed(); return null;
  }
  /** When it starts if nobody else comes in. */
  private expect(lobby: Lobby, more: boolean) { lobby.more = more; lobby.starts = Math.min(lobby.latest, lobby.last + (more ? this.pace.likely : this.pace.quiet) * 1000); }
  /** Somebody is choosing how to play. */
  choosing() { this.asked = this.now(); this.stretch(); }
  /** Waits longer if somebody seems to be about to come. Whoever came in last also asked while they were choosing, so only what comes after that is somebody else. */
  private stretch() { const { public: open } = this; if (open.starts !== null && !open.more && (this.asked > open.last || this.near())) { this.expect(open, true); this.tell(open); this.changed(); } }
  leave(who: Waiter) {
    for (const lobby of this.all) if (lobby.waiting.includes(who)) { lobby.waiting = lobby.waiting.filter((w) => w !== who); lobby.seen = this.now(); if (!lobby.waiting.length) lobby.starts = null; else this.tell(lobby); }
    this.changed();
  }
  /** Whoever came first to a private one says when. Not while the match from before goes on: those who are in it would be left out. */
  go(who: Waiter) { const lobby = [...this.private.values()].find((l) => l.waiting[0] === who); if (lobby && !this.playing(lobby)) this.begin(lobby); }
  private begin(lobby: Lobby) { const who = lobby.waiting; lobby.waiting = []; lobby.starts = null; lobby.seen = this.now(); if (!this.start(lobby, who)) for (const w of who) w.refuse('full'); }

  private tell(lobby: Lobby) {
    const { code, waiting, starts } = lobby, people = waiting.length; lobby.told = this.now(); const playing = code !== null && this.playing(lobby);
    waiting.forEach((w, i) => w.say({ t: 'lobby', people, of: this.size, seconds: starts === null ? null : Math.max(0, Math.ceil((starts - this.now()) / 1000)), ...(code ? { code, names: waiting.map((o) => o.name) } : {}), ...(code && !i ? { host: 1 as const } : {}), ...(playing ? { playing: 1 as const } : {}), ...(lobby.more && starts !== null ? { more: 1 as const } : {}) }));
  }
  /** The match that came out of a private one has ended. */
  ended(code: string) { const lobby = this.private.get(code); if (lobby) { lobby.seen = this.now(); this.tell(lobby); } }

  /** Milliseconds until the next start, message or expiry when there are no matches. A code still works at exactly KEPT_MS. */
  get waitMs(): number | null {
    const open = this.public;
    let next = open.starts === null ? Infinity : Math.min(open.starts, open.told + TELL_MS);
    for (const lobby of this.private.values()) next = Math.min(next, lobby.waiting.length ? lobby.told + TELL_MS : lobby.seen + KEPT_MS + 1);
    return next === Infinity ? null : Math.max(1, Math.min(KEPT_MS + 1, Math.ceil(next - this.now())));
  }
  /** Looks at the clock. */
  tick() {
    const open = this.public; if (open.starts === null && !this.private.size) return;
    const now = this.now();
    if (open.starts !== null) {
      if (now >= open.starts) this.begin(open);
      this.stretch();
      if (open.waiting.length && now - open.told >= TELL_MS) this.tell(open);
    }
    for (const lobby of this.private.values()) {
      if (lobby.waiting.length) { if (now - lobby.told >= TELL_MS) this.tell(lobby); }
      else if (now - lobby.seen > KEPT_MS) { if (this.playing(lobby)) lobby.seen = now; else this.private.delete(lobby.code!); }
    }
  }
  /** Nobody is going to start anything for a while. */
  clear(code: 'updating' | 'no_room') { for (const lobby of this.all) { const who = lobby.waiting; lobby.waiting = []; lobby.starts = null; for (const w of who) w.refuse(code); } if (code === 'no_room') this.private.clear(); this.changed(); }
}

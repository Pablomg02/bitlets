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
  /** When it starts, for the public one, and when it would at the latest however many more come. */
  starts: number | null; latest: number; /** When they were last told how it goes. */ told: number;
  /** The last time that there was somebody in it. */
  seen: number;
}
/** What starting needs from the rest of the server. Null when there is no room for another match. */
export type Start = (lobby: Lobby, who: Waiter[]) => boolean;

/** How long a private one is kept with nobody in it, nor in the match that came out of it, and how much longer than the first wait the public one can take. */
const KEPT_MS = 60_000, EXTRA_MS = 10_000;
/** How often those who wait hear something, so that a page knows that its connection is still good. */
const TELL_MS = 4000;

/** The waiting rooms of the eliminations. There is one for everybody and one for each private match. */
export class Lobbies {
  readonly public: Lobby = { code: null, owner: '', bots: 'mixed', waiting: [], starts: null, latest: 0, told: 0, seen: 0 };
  readonly private = new Map<string, Lobby>();
  /** How many fit in a match, which a small server may have lowered. */ size: number = ELIMINATION.size;
  private now: () => number; private start: Start; /** Whether the last match of a private one goes on. */ private playing: (lobby: Lobby) => boolean;
  constructor(start: Start, playing: (lobby: Lobby) => boolean, now: () => number = Date.now) { this.start = start; this.playing = playing; this.now = now; }

  private get all() { return [this.public, ...this.private.values()]; }
  /** Everybody who waits anywhere. */
  get waiting(): Waiter[] { return this.all.flatMap((l) => l.waiting); }
  open(code: string, owner: string, bots: BotChoice) { this.private.set(code, { code, owner, bots, waiting: [], starts: null, latest: 0, told: 0, seen: this.now() }); }

  enter(lobby: Lobby, who: Waiter): 'full' | null {
    // Somebody with two pages is one person.
    if (who.account !== null) for (const w of this.waiting) if (w.account === who.account) { this.leave(w); w.refuse('elsewhere'); }
    if (lobby.waiting.length >= this.size) return 'full';
    const now = this.now(); lobby.waiting.push(who); lobby.seen = now;
    if (!lobby.code) {
      if (lobby.starts === null) { lobby.starts = now + ELIMINATION.wait * 1000; lobby.latest = lobby.starts + EXTRA_MS; }
      else lobby.starts = Math.min(lobby.latest, Math.max(lobby.starts, now + ELIMINATION.joined * 1000));
      if (lobby.waiting.length >= this.size) lobby.starts = now;
    }
    this.tell(lobby); return null;
  }
  leave(who: Waiter) {
    for (const lobby of this.all) if (lobby.waiting.includes(who)) { lobby.waiting = lobby.waiting.filter((w) => w !== who); lobby.seen = this.now(); if (!lobby.waiting.length) lobby.starts = null; else this.tell(lobby); }
  }
  /** Whoever came first to a private one says when. Not while the match from before goes on: those who are in it would be left out. */
  go(who: Waiter) { const lobby = [...this.private.values()].find((l) => l.waiting[0] === who); if (lobby && !this.playing(lobby)) this.begin(lobby); }
  private begin(lobby: Lobby) { const who = lobby.waiting; lobby.waiting = []; lobby.starts = null; lobby.seen = this.now(); if (!this.start(lobby, who)) for (const w of who) w.refuse('full'); }

  private tell(lobby: Lobby) {
    const { code, waiting, starts } = lobby, people = waiting.length; lobby.told = this.now(); const playing = code !== null && this.playing(lobby);
    waiting.forEach((w, i) => w.say({ t: 'lobby', people, of: this.size, seconds: starts === null ? null : Math.max(0, Math.ceil((starts - this.now()) / 1000)), ...(code ? { code, names: waiting.map((o) => o.name) } : {}), ...(code && !i ? { host: 1 as const } : {}), ...(playing ? { playing: 1 as const } : {}) }));
  }
  /** The match that came out of a private one has ended. */
  ended(code: string) { const lobby = this.private.get(code); if (lobby) { lobby.seen = this.now(); this.tell(lobby); } }

  /** Looks at the clock. */
  tick() {
    const now = this.now(); if (this.public.starts !== null && now >= this.public.starts) this.begin(this.public);
    for (const lobby of this.all) if (lobby.waiting.length && now - lobby.told >= TELL_MS) this.tell(lobby);
    for (const [code, lobby] of this.private) if (!lobby.waiting.length && now - lobby.seen > KEPT_MS) { if (this.playing(lobby)) lobby.seen = now; else this.private.delete(code); }
  }
  /** Nobody is going to start anything for a while. */
  clear(code: 'updating' | 'no_room') { for (const lobby of this.all) { const who = lobby.waiting; lobby.waiting = []; lobby.starts = null; for (const w of who) w.refuse(code); } if (code === 'no_room') this.private.clear(); }
}

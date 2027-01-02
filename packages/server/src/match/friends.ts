import { FRIENDS } from '@bitlets/shared';
import { readable } from '../storage/passwords.ts';
import type { Player, Room } from './room.ts';

/** 79 random bits: guessing one is hopeless. */
const LETTERS = 16;
/** How long a match keeps places for the friends who are missing: from when the first one goes in, and again from when one leaves. */
const KEEP_MS = 3 * 60_000;
/** The most of a match that can be kept like that, and how many invitations there can be at once. */
const KEPT_SHARE = 0.25, MOST = 5000;

/** An invitation to play together in a public match. It is only in memory, and whoever has the code is one of the team. */
export interface Team {
  readonly code: string;
  /** Where it was asked for from. */
  readonly owner: string;
  /** The match they are in, and what they share there: see `crew` in `Bit`. */
  room: Room | null; crew: number;
  /** Until when there are places kept for them, and the last time that any of them was in a match. */
  keeps: number; seen: number;
}

/** The friends who play together. None of this is ever written down. */
export class Friends {
  private teams = new Map<string, Team>();
  private now: () => number;
  constructor(now: () => number = Date.now) { this.now = now; }

  /** The code of a new invitation, or null when there are too many. It ties up no match until somebody goes in. */
  invite(owner: string): string | null {
    if (this.teams.size >= MOST) this.sweep(); if (this.teams.size >= MOST) return null;
    const code = readable(LETTERS); this.teams.set(code, { code, owner, room: null, crew: 0, keeps: 0, seen: this.now() }); return code;
  }
  /** What comes from a browser can be anything. */
  find(code: unknown): Team | null { const team = typeof code === 'string' ? this.teams.get(code.toUpperCase()) : undefined; return team && !this.expired(team) ? team : null; }
  members({ room, code }: Team): Player[] { return room ? [...room.players].filter((p) => p.friends === code) : []; }

  /** Somebody of the team is about to go into this match. Returns what they share there. */
  enter(team: Team, room: Room): number {
    if (!this.members(team).length) { if (team.room !== room) { team.room = room; team.crew = room.sim.id(); } team.keeps = this.now() + KEEP_MS; }
    team.seen = this.now(); return team.crew;
  }
  /** The code of the team that a bit is still in, if it has a place for its player. */
  back({ bit }: Player): string | null {
    for (const team of this.teams.values()) if (team.crew === bit.crew && team.room?.sim.bits.includes(bit)) return this.members(team).length < FRIENDS.most ? team.code : null;
    return null;
  }
  left(code: string | null) { const team = code && this.teams.get(code); if (team) { team.seen = this.now(); team.keeps = team.seen + KEEP_MS; } }

  /** Places of a match kept for friends of those who are in it, without counting those of one team. Never more than a part of it, nor for two teams of the same address. */
  kept(room: Room, except: Team | null = null): number {
    const owners = new Set<string>(); let n = 0;
    for (const team of this.teams.values()) {
      if (team === except || team.room !== room || team.keeps <= this.now() || owners.has(team.owner)) continue;
      const there = this.members(team).length; if (there) { owners.add(team.owner); n += Math.max(0, FRIENDS.most - there); }
    }
    return Math.min(n, Math.floor((room.players.size + room.places) * KEPT_SHARE));
  }

  private expired(team: Team) {
    if (team.room) for (const p of team.room.players) if (p.friends === team.code) { team.seen = this.now(); return false; }
    return this.now() - team.seen > FRIENDS.minutes * 60_000;
  }
  /** An invitation outlives its match. Release the old room even if another has since taken its code. */
  sweep(rooms?: ReadonlyMap<string, Room>) {
    for (const team of this.teams.values()) {
      if (rooms && team.room && rooms.get(team.room.code) !== team.room) team.room = null;
      if (this.expired(team)) this.teams.delete(team.code);
    }
  }
}

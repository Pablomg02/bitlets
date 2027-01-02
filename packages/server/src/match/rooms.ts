import { randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { WebSocket } from 'ws';
import {
  ABILITIES, AMMO_IDS, ELIMINATION, CLAIM_MINUTES, FRIENDS, mostIn, prizeFor, abilityOut, abilitySale, canStartWith, hasSkin, isFree, PROTOCOL, TICK_RATE, armorPrice, armorSale, entryWith, hasSupplies, isEntry, noSupplies, saleValue, suppliesOut, suppliesPrice, UPDATE_SECONDS,
  type AbilityId, type Away, type BotChoice, type ClientMessage, type Life, type Mode, type ServerMessage, type SpawnOptions, type Supplies, type WeaponId, type Worn, bonusOf, isAllIn, reachedIn,
} from '@bitlets/shared';
import { Limiter, Places, shares } from '../api/limiter.ts';
import { networksOf } from '../api/request.ts';
import type { Config } from '../config.ts';
import { Fleeting } from '../fleeting.ts';
import { cleanLook, type Accounts, type Ending } from '../storage/accounts.ts';
import { isNewName } from '../storage/names.ts';
import { readable } from '../storage/passwords.ts';
import { noMarks, type Marks } from '../storage/armories.ts';
import type { Session } from '../storage/sessions.ts';
import type { Telemetry } from '../telemetry/telemetry.ts';
import { Friends, type Team } from './friends.ts';
import { Lobbies, type Lobby, type Waiter } from './lobbies.ts';
import { Room, armorOut, summaryOf, weaponOut, type Player, type RoomHost, type Spawn } from './room.ts';

/** Private rooms one address may have open at once: itself and, over IPv6, the /56 and the /48 it is in. With as much room as in other limits, one person could take them all. */
const ROOMS_PER_ADDRESS = [2, 2, 4];
/** Times a minute that an address may ask to enter a match, for each connection it may have. Each one is work for the matches, and also a way to look for private rooms by trying codes. */
const JOINS_PER_CONNECTION = 5;
const EMPTY_ROOM_MS = 60_000, JOIN_DEADLINE_MS = 5000, MESSAGES_PER_SECOND = 90;
const STEP_MS = 1000 / TICK_RATE;
/**
 * How long it remembers how the life of somebody who did not come back ended, if nobody asks, and how many of them. For an account a day, because whoever finds their inventory empty finds it the next
 * time that they play. For a guest as long as what they upload waits for an account: there is nothing else to look at afterwards.
 */
const MISSED_MS = 86_400_000, MISSED_GUEST_MS = CLAIM_MINUTES * 60_000, MOST_MISSED = 5000;
type Missed = { end: End; room: string | null; keys: Who[] };
type End = Extract<ServerMessage, { t: 'end' }>;
/** By account or, for a guest, by the tokens with which they could have come back. */
type Who = number | string;
/** Only that of a private match leads anywhere. */
const codeOf = (room: Room) => (room.isPrivate ? room.invite ?? room.code : null);
/**
 * How often it looks at which connections have gone quiet, and how many looks in a row it takes to give one up: between 15 and 20 seconds without a word. There is no hurry, because a
 * page that notices a cut comes back through another connection long before.
 */
const LOOK_MS = 5000, QUIET_LOOKS = 3;
/** How often it looks whether the matches can end before an update, and how long it waits afterwards for somebody to stop the server. If nobody does, people can play again. */
const ENDS_MS = 250, FORGOTTEN_MS = 60_000;
type Refused = Extract<ServerMessage, { t: 'error' }>['code'];
type Join = Extract<ClientMessage, { t: 'join' }>;
/** What each life says that it brings. A browser wrote it, so it can be anything. */
type Wanted = { entry: unknown; look?: unknown; supplies?: unknown; stored?: unknown; storedAbility?: unknown; storedArmor?: unknown };
/** What an account would get for uploading so much at once. */
const extra = (life: Life, tokens: number) => { const bonus = life.round ? 0 : bonusOf(life, tokens), { refund, round } = life, prize = round?.place ? prizeFor(round.place, reachedIn(life)) : 0; return { ...(round ? { of: round.of, ...(round.place ? { place: round.place } : {}) } : {}), ...(prize ? { prize } : {}), ...(bonus ? { bonus } : {}), ...(refund ? { refund } : {}), ...(isAllIn(life.mk ?? 0, reachedIn(life), bonus) ? { trophy: 1 as const } : {}) }; };
/** The part of the final screen about armour and supplies. `asked` is what was uploaded, and `kept` what fitted. */
const report = (armor: Worn | null, sold: number, asked: Supplies, kept = asked) => { const many = ({ patches, ammo }: Supplies) => patches.length + AMMO_IDS.reduce((n, id) => n + ammo[id], 0), full = many(kept) < many(asked); return { ...(armor ? { armor: { ...armor, sold } } : {}), ...(full || hasSupplies(kept) ? { supplies: { ...kept, ...(full ? { full: 1 as const } : {}) } } : {}) }; };

/** Every match running on this server, and the way into them. */
export class Rooms implements RoomHost {
  readonly rooms = new Map<string, Room>();
  readonly friends = new Friends();
  /** Where people wait for an elimination. */
  readonly lobbies = new Lobbies((lobby, who) => this.start(lobby, who), (lobby) => {
    for (const r of this.rooms.values()) if (r.invite === lobby.code && !r.isOver) return true;
    return false;
  });
  /** How each one who waits goes in. */
  private entries = new Map<Waiter, (room: Room) => void>();
  private config: Config;
  private accounts: Accounts;
  private telemetry: Telemetry | null;
  private connections: Places; private joins: Limiter;
  /** How to cut every connection opened with a session, by session. */
  private cuts = new Map<string, Set<() => void>>();
  /** Every open connection, and how many looks there have been since it last said anything. */
  private lines = new Set<{ ws: WebSocket; quiet: number }>();
  private lost = { accounts: new Fleeting<Who, Missed>(MISSED_MS, Date.now, MOST_MISSED), guests: new Fleeting<Who, Missed>(MISSED_GUEST_MS, Date.now, MOST_MISSED) };
  private watch: NodeJS.Timeout;
  private timer: NodeJS.Timeout | undefined;
  private last = 0;
  private debt = 0;
  private closed = false;
  /** When the matches end because another version is about to come in, or null. */
  private ends: number | null = null; private ender: NodeJS.Timeout | undefined;
  /** How many times everybody had started over the last time that it looked. */
  private era: number;
  /** Average milliseconds of work per tick, for the health report. */
  load = 0;
  /** When somebody is refused because of how many connections their address has. */
  onCrowded: () => void = () => {};

  constructor(config: Config, accounts: Accounts, telemetry: Telemetry | null, lookEvery = LOOK_MS) {
    this.config = config; this.accounts = accounts; this.telemetry = telemetry; this.era = accounts.resets(); this.watch = setInterval(() => this.look(), lookEvery);
    this.connections = new Places(config.maxPerAddress); this.joins = new Limiter(JOINS_PER_CONNECTION * config.maxPerAddress, 60_000, Date.now);
    this.lobbies.size = Math.min(config.roomSize, ELIMINATION.size); this.lobbies.changed = () => this.watchLobbies();
    this.lobbies.near = () => {
      for (const r of this.rooms.values()) if (r.mode === 'elimination' && !r.isPrivate) for (const p of r.players) if (p.bit.gone && p.ws) return true;
      return false;
    };
  }

  get playerCount() { let n = this.lobbies.waiting.length; for (const r of this.rooms.values()) n += r.players.size; return n; }
  /** For whoever is choosing how to play: how many people there are in each of the public ones, and when the next elimination starts if somebody is already waiting. */
  get modes(): Record<Mode, { people: number }> & { elimination: { waiting: number; seconds: number | null } } {
    const { waiting, starts } = this.lobbies.public;
    const modes = { king: { people: 0 }, elimination: { people: waiting.length, waiting: waiting.length, seconds: starts === null ? null : Math.max(0, Math.ceil((starts - Date.now()) / 1000)) } };
    for (const r of this.rooms.values()) if (!r.isPrivate) modes[r.mode].people += r.players.size;
    return modes;
  }

  /** With no matches, sleep until a lobby needs attention. Opening the first room takes over this timer. */
  private watchLobbies() {
    if (this.closed || this.rooms.size) return;
    clearTimeout(this.timer); this.load = 0;
    const delay = this.lobbies.waitMs;
    this.timer = delay === null ? undefined : setTimeout(this.advance, delay);
  }
  /**
   * Fixed steps whatever the timer does. After a long pause the matches slow down instead of racing to catch up. It wakes up just when the
   * next step is due: what the snapshots come early or late, the players see as delay.
   */
  private advance = () => {
    if (!this.rooms.size) { this.lobbies.tick(); this.watchLobbies(); return; }
    const now = performance.now();
    this.debt = Math.min(this.debt + now - this.last, STEP_MS * 8); this.last = now; this.lobbies.tick();
    while (this.debt >= STEP_MS) {
      this.debt -= STEP_MS;
      const t = performance.now();
      for (const r of this.rooms.values()) {
        const { code } = r;
        try { r.tick(); } catch (e) { console.error(`Room ${code} closed by an error:`, e); r.close(); this.rooms.delete(code); if (r.invite) this.lobbies.ended(r.invite); continue; }
        if (r.isSpent || (!r.players.size && Date.now() - r.emptySince > EMPTY_ROOM_MS)) { r.close(); this.rooms.delete(code); if (r.invite) this.lobbies.ended(r.invite); }
      }
      this.load += (performance.now() - t - this.load) * 0.02;
    }
    if (this.closed) return;
    if (!this.rooms.size) { this.watchLobbies(); return; }
    // The time spent here already comes out of the wait. Count it in the debt only on the next call.
    const spent = performance.now() - now;
    this.timer = setTimeout(this.advance, Math.max(1, Math.ceil(STEP_MS - this.debt - spent)));
  };

  /* ---------- Another version ---------- */
  get updating() { return this.ends !== null; }
  /** Seconds until the matches end for another version: 0 once they have, and null if nobody has said that there is one. */
  get updatesIn(): number | null { return this.ends === null ? null : Math.max(0, Math.ceil((this.ends - Date.now()) / 1000)); }
  /**
   * Another version is ready. Whoever is playing hears it and has a while to finish, and nobody starts another life. The matches end when the time is up, or before if
   * nobody is alive in them. It does not stop the server: whoever has asked for this does it then.
   */
  warn(seconds = UPDATE_SECONDS) {
    if (this.closed || this.updating) return; this.ends = Date.now() + seconds * 1000;
    for (const room of this.rooms.values()) for (const p of room.players) this.tellUpdate(room, p);
    this.lobbies.clear('updating'); this.endInTime();
  }
  private tellUpdate(room: Room, p: Player) { if (this.updating) room.send(p, { t: 'updating', seconds: this.updatesIn! }); }
  private endInTime() {
    if (Date.now() < this.ends! && this.find((p) => !p.bit.gone)) { this.ender = setTimeout(() => this.endInTime(), ENDS_MS); return; }
    this.ends = Date.now(); for (const r of this.rooms.values()) r.close(); this.rooms.clear();
    this.ender = setTimeout(() => { this.ends = null; console.warn('The matches ended for an update, and nobody has stopped the server. People can play again'); }, FORGOTTEN_MS);
  }

  /* ---------- Rooms ---------- */
  open(isPrivate: boolean, owner = '', bots: BotChoice = 'mixed', mode: Mode = 'king'): Room | null {
    if (!this.fits(isPrivate, owner, mode)) return null;
    const room = new Room(this.newCode(), isPrivate, owner, this.config.roomSize, randomInt(2 ** 31), this, this.telemetry, bots, mode);
    room.era = this.era; this.rooms.set(room.code, room);
    if (this.rooms.size === 1) {
      clearTimeout(this.timer); this.debt = 0; this.last = performance.now();
      this.timer = setTimeout(this.advance, Math.ceil(STEP_MS));
    }
    return room;
  }
  /** What sort of private match a code leads to, or null if to none. */
  modeOf(code: string): Mode | null { const named = code.toUpperCase(); return this.lobbies.private.has(named) ? 'elimination' : this.rooms.get(named)?.isPrivate ? 'king' : null; }
  private newCode() { let code = readable(6); while (this.rooms.has(code) || this.lobbies.private.has(code)) code = readable(6); return code; }
  /** A private match, or the waiting room of one if it is an elimination. Returns its code. */
  invite(owner: string, bots: BotChoice = 'mixed', mode: Mode = 'king'): string | null {
    if (mode === 'king') return this.open(true, owner, bots)?.code ?? null;
    if (!this.fits(true, owner)) return null; const code = this.newCode(); this.lobbies.open(code, owner, bots); return code;
  }
  /** Those who were waiting go in, all at once. */
  private start(lobby: Lobby, who: Waiter[]): boolean {
    // The place of a private one is already counted by its waiting room.
    const room = this.open(lobby.code !== null, lobby.code !== null ? '' : lobby.owner, lobby.bots, 'elimination'); if (!room) return false; room.invite = lobby.code;
    for (const w of who) this.entries.get(w)?.(room);
    if (!room.players.size) { room.close(); this.rooms.delete(room.code); return true; } room.begin(); return true;
  }
  /** Whether there is room for one more match. A waiting room takes up as much as the match that comes out of it. */
  private fits(isPrivate: boolean, owner: string, mode: Mode = 'king'): boolean {
    const { maxRooms } = this.config, lobbies = [...this.lobbies.private.values()]; if (this.closed || this.updating || this.rooms.size >= maxRooms) return false;
    // Some room is always left for the endless match of everybody, so that neither private ones nor eliminations, which take a room each time, can close it.
    const all = [...[...this.rooms.values()].filter((r) => r.isPrivate && !r.invite), ...lobbies], kept = maxRooms > 1 ? Math.max(1, Math.floor(maxRooms / 4)) : 0, others = all.length + [...this.rooms.values()].filter((r) => !r.isPrivate && r.mode === 'elimination').length;
    if (!isPrivate && mode === 'elimination') return others < maxRooms - kept;
    // Asked with no owner it is for somebody who already has a waiting room.
    if (isPrivate && owner) {
      if (others >= maxRooms - kept || networksOf(owner).some((net, i) => all.filter((r) => networksOf(r.owner).includes(net)).length >= ROOMS_PER_ADDRESS[i]!)) return false;
    }
    return true;
  }
  /**
   * A code is an invitation to a private match. Nobody chooses a public one: whoever says that they were already in it, and has no bit there any more, goes where
   * everybody goes, because it cannot be checked.
   */
  private pick(code: string | null, returning: boolean): Room | Refused {
    const found = code ? this.rooms.get(code.toUpperCase()) : null, /* Nobody comes into an elimination that has started. */ named = found?.mode === 'king' ? found : null;
    if (code && !(returning && named && !named.isPrivate)) return !named?.isPrivate ? 'no_room' : named.places > 0 ? named : 'full';
    return this.withPlaces(1) ?? this.open(false) ?? 'full';
  }
  /** What is left of a match after what it keeps for friends who are on their way, other than those of `team`. */
  private placesIn(room: Room, team: Team | null) { return room.places - this.friends.kept(room, team); }
  /** The fullest public match where so many people fit. */
  private withPlaces(n: number, team: Team | null = null): Room | undefined {
    let best: Room | undefined;
    for (const r of this.rooms.values()) {
      // Check reservations only for a room that could win. The first wins a tie.
      if (r.mode !== 'king' || r.isPrivate || r.places < n || (best && r.players.size <= best.players.size)) continue;
      if (this.placesIn(r, team) >= n) best = r;
    }
    return best;
  }
  /** The match of a team or, for the first one who goes in, one where all of them fit. */
  private meet(team: Team): Room | Refused {
    const there = this.friends.members(team).length; if (there >= FRIENDS.most) return 'team_full';
    if (there) return this.placesIn(team.room!, team) > 0 ? team.room! : 'match_full';
    return this.withPlaces(Math.min(FRIENDS.most, this.config.roomSize), team) ?? this.open(false) ?? this.withPlaces(1, team) ?? 'full';
  }
  left(p: Player) { this.friends.left(p.friends); }
  back(p: Player) { return this.friends.back(p); }
  playing(account: number): boolean { return !!this.find((p) => p.account === account); }
  /** What of what it is playing with was bought in the armoury. */
  marksOf(account: number): Marks { const p = this.find((q) => q.account === account)?.player; return p && !p.bit.gone ? p.marks : noMarks; }
  private find(test: (p: Player) => boolean): { room: Room; player: Player } | null {
    for (const room of this.rooms.values()) for (const player of room.players) if (test(player)) return { room, player };
    return null;
  }

  /* ---------- Whoever is not there ---------- */
  missed(p: Player, end: End, room: Room) { const keys: Who[] = p.account !== null ? [p.account] : [p.resume, ...(p.before ? [p.before] : [])]; for (const k of keys) this.lostOf(k).set(k, { end, room: codeOf(room), keys }); }
  private lostOf(who: Who) { return typeof who === 'number' ? this.lost.accounts : this.lost.guests; }
  forget(who: Who) { for (const k of this.lostOf(who).get(who)?.keys ?? []) this.lostOf(k).delete(k); }
  /** It may have been waiting for longer than what it says. */
  private stillGood(end: End | null): End | null { if (!end?.claim || this.accounts.claims.find(end.claim)) return end; const { claim: _, ...rest } = end; return { ...rest, expired: 1 }; }
  /** Whether an address may have one more bit. The ones that wait for somebody count as much as the rest, and coming back to one is never refused. */
  private hasRoom(address: string) {
    const limits = shares(address, this.config.maxPerAddress);
    // Count down the places left in each of these networks, stopping as soon as one is full.
    const full = (networks: readonly string[]) => {
      for (let i = 0; i < limits.length; i++) {
        const limit = limits[i];
        if (networks.includes(limit.net) && --limit.most <= 0) return true;
      }
      return false;
    };
    for (const w of this.lobbies.waiting) if (full(networksOf(w.address))) return false;
    for (const r of this.rooms.values()) for (const p of r.players) if (full(p.networks ??= networksOf(p.address))) return false;
    return true;
  }
  /** The one with that account or, for a guest, with that token. */
  private absent(account: number | null, token: unknown) { return account !== null ? this.find((p) => p.account === account) : typeof token === 'string' ? this.find((p) => p.account === null && (p.resume === token || p.before === token)) : null; }
  /** What a page that has just been opened should know of a life that it left halfway. */
  away(account: number | null, token: unknown): Away {
    const there = this.absent(account, token), none: Away = { bit: null, end: null, room: null };
    if (there) {
      const { room, player } = there, seconds = room.waits(player); if (!player.bit.gone) return seconds === undefined ? { ...none, busy: 1 } : { bit: { seconds }, end: null, room: codeOf(room) };
      return player.unseen ? { bit: null, end: this.stillGood(room.ending(player)), room: codeOf(room) } : { ...none, busy: 1 };
    }
    const who = account ?? (typeof token === 'string' ? token : ''), lost = this.lostOf(who).get(who); if (lost) return { bit: null, end: this.stillGood(lost.end), room: lost.room };
    const haul = account === null ? this.haul(token) : null; return haul ? { bit: null, end: { ...haul, away: 1 }, room: null } : none;
  }
  /** They know it now. */
  told(account: number | null, token: unknown) { const there = this.absent(account, token); if (there?.player.bit.gone) there.player.unseen = false; this.forget(account ?? (typeof token === 'string' ? token : '')); }
  /** What a guest uploaded and is waiting under their token. */
  private haul(token: unknown): End | null {
    const kept = this.accounts.claims.find(token);
    return kept && { t: 'end', how: kept.life.round?.home !== undefined ? 'deleted' : 'uploaded', saved: false, balance: null, claim: token as string, summary: summaryOf(kept.life, kept.tokens), ...extra(kept.life, kept.tokens), ...this.nextFor(kept.life, kept.life.round?.home !== undefined ? 'deleted' : 'uploaded', kept.tokens), ...(kept.weapon ? { weapon: { ...kept.weapon, sold: 0 } } : {}), ...(kept.ability ? { ability: { id: kept.ability, sold: 0 } } : {}), ...report(kept.armor, 0, kept.supplies) };
  }

  /* ---------- RoomHost ---------- */
  finish(p: Player, ending: Ending, tokens: number, counts: boolean, room: Room) {
    // Everybody may have started over since this match began, a moment ago: then what it has belongs to what there was before, and not even what was brought to a private one comes back. It looks once nobody
    // else can write, and saves before anybody can: the tool may be in the middle of it, and looking before waiting for it would save on top of what it leaves.
    return this.accounts.together((): ReturnType<RoomHost['finish']> => (room.era === this.accounts.resets() ? this.save(p, ending, tokens, counts) : { saved: false, balance: null }));
  }
  private save(p: Player, ending: Ending, tokens: number, counts: boolean): ReturnType<RoomHost['finish']> {
    // Private rooms are for fun: whatever was brought in comes back, and nothing else is saved.
    if (!counts) { if (p.account !== null && p.bit.life.brought) this.accounts.refund(p.account, p.bit.life.brought); return { saved: false, balance: null }; }
    const weapon = ending === 'uploaded' ? weaponOut(p.bit) : null, ability = ending === 'uploaded' ? abilityOut(p.bit) : null, armor = ending === 'uploaded' ? armorOut(p.bit) : null, supplies = ending === 'uploaded' ? suppliesOut(p.bit) : noSupplies();
    if (p.account !== null) { const { unlocked, won, bonus, prize, refund, daily, most, trophy, levels, stand, sold, abilitySold, armorSold, supplies: kept, best, next, errand, opens, stored, storedAbility, storedArmor } = this.accounts.record(p.account, { life: p.bit.life, ending, tokens, weapon, ability, armor, supplies, marks: p.marks }); const balance = this.accounts.balance(p.account), league = balance === null ? null : this.accounts.leagueAfter(p.account, { life: p.bit.life, tokens }); return { saved: true, balance, ...(bonus ? { bonus } : {}), ...(prize ? { prize } : {}), ...(refund ? { refund } : {}), ...(daily ? { daily } : {}), ...(most ? { most: 1 as const } : {}), ...(trophy ? { trophy: 1 as const } : {}), ...(levels ? { levels } : {}), ...(stand ? { stand: 1 as const } : {}), ...(league ? { league } : {}), ...(weapon ? { weapon: { ...weapon, sold } } : {}), ...(ability ? { ability: { id: ability, sold: abilitySold } } : {}), ...report(armor, armorSold, supplies, kept), ...(unlocked.length ? { unlocked } : {}), ...(won.length ? { won } : {}), ...(best ? { best: 1 as const } : {}), ...(next ? { next } : {}), ...(errand ? { errand } : {}), ...(opens ? { opens } : {}), ...(stored ? { stored } : {}), ...(storedAbility ? { storedAbility } : {}), ...(storedArmor ? { storedArmor } : {}) }; }
    // Nothing is kept for an account that cannot be created, or to give it nothing. Nor is there any challenge to talk about.
    if (!this.config.allowSignup) return { saved: false, balance: null };
    const next = this.nextFor(p.bit.life, ending, tokens), { life } = p.bit, prized = !!life.round?.place && prizeFor(life.round.place, reachedIn(life)) > 0;
    // A prize is worth keeping even if everything else had been spent.
    if (!prized && ((ending !== 'uploaded' && tokens < 1) || (tokens < 1 && !weapon && !ability && !armor && !hasSupplies(supplies) && !life.refund))) return { saved: false, balance: null, ...next };
    // Always the token that the browser already has for returning to its match, and never a new one: that would be lost with the message if the connection is down, and a
    // connection can be down for a while before anyone notices. The browser tries to return, and finds the haul, as `join` does below. Each life has its own token.
    this.accounts.claims.keep(p.resume, { tokens, weapon, ability, armor, supplies, life: p.bit.life });
    return { saved: false, balance: null, claim: p.resume, ...extra(p.bit.life, tokens), ...next, ...(weapon ? { weapon: { ...weapon, sold: 0 } } : {}), ...(ability ? { ability: { id: ability, sold: 0 } } : {}), ...report(armor, 0, supplies) };
  }

  /** Where a guest uploaded from and what it bought are not kept for the account, so they do not count here either. */
  private nextFor({ cloud: _c, deals: _d, ...life }: Life, ending: Ending, tokens: number) { const next = this.accounts.nextFor(life, ending, tokens); return next ? { next } : {}; }

  /* ---------- Connections ---------- */
  /**
   * A network that fails does not always close the connection. The one that has gone silent is cut here, and then it is like any other that has dropped. Whoever plays
   * is always saying something. Whoever does not is asked with a ping, which browsers answer by themselves, even in a hidden tab. It counts looks and not time, so a pause
   * of the server itself blames nobody.
   */
  private look() { this.friends.sweep(this.rooms); for (const line of this.lines) if (line.quiet >= QUIET_LOOKS) line.ws.terminate(); else if (line.quiet++) line.ws.ping(); }

  /**
   * Checks what the player chose. Anything missing or not allowed falls back to the basics. What is stored leaves the inventory here, and the tokens leave the account, so
   * call it only when the match is certain. In a private one it is a copy: nothing in it counts. What does not fit in the limit stays where it was: the weapon goes
   * first, then the ability, the armour, the consumables, the bullets and the tokens.
   */
  private spawnOptions(account: number | null, m: Join, wanted: Wanted, isPrivate: boolean, mode: Mode): Spawn {
    const work = () => this.takeWhat(account, m, wanted, isPrivate, mode); if (account === null) return work(); const { taken, marks } = this.accounts.together(() => this.accounts.taking(account, work)); return { ...taken, marks };
  }
  /** What the others read. Nobody without an account goes by the name of one. */
  private nameFor(account: number | null, asked: string): string {
    if (account !== null) return this.accounts.nameOf(account)!; const name = isNewName(asked) ? asked : `Guest-${randomInt(1000, 9999)}`;
    return this.accounts.exists(name) ? `${[...name].slice(0, 11).join('')}-${randomInt(1000, 9999)}` : name;
  }
  private takeWhat(account: number | null, m: Join, { entry: asked, look = m.look, supplies: extra }: Wanted, isPrivate: boolean, mode: Mode): SpawnOptions {
    const { accounts } = this, most = mostIn(mode), mine = account !== null ? accounts.stored(account).find((s) => s.id === m.stored) : undefined, gun = mine && entryWith({ id: mine.weapon, ...(mine.trait ? { trait: mine.trait } : {}) }, null, 0, most) >= 0 ? accounts.takeOut(account!, mine.id, isPrivate) : null, stored = gun?.weapon ?? null;
    const waiting = account !== null ? accounts.storedAbilities(account).find((s) => s.id === m.storedAbility) : undefined, taken = waiting && entryWith(stored, waiting.ability, 0, most) >= 0 ? accounts.takeOutAbility(account!, waiting.id, isPrivate) : null, found = taken?.ability ?? null;
    const owned = account !== null ? this.accounts.owned(account) : undefined, base: WeaponId = canStartWith(m.weapon, owned) ? m.weapon : 'pistol', left = (rest = 0) => entryWith(stored, found, rest, most);
    const piece = account !== null ? accounts.storedArmor(account).find((s) => s.id === m.storedArmor) : undefined, armor = piece && left(armorPrice(piece.armor, piece.points)) >= 0 ? accounts.takeOutArmor(account!, piece.id, isPrivate) : null, worn = armor ? armorPrice(armor.id, armor.points) : 0;
    const supplies = account !== null ? accounts.takeSupplies(account, extra, stored ? [stored.id, base] : [base], left(worn), isPrivate) : noSupplies();
    const entry = mode === 'king' && isEntry(asked) && asked > 0 && asked <= left(worn + suppliesPrice(supplies)) && account !== null && this.accounts.bring(account, asked) ? asked : 0, skin = m.weapon === base && owned && hasSkin(base, m.skin, owned) ? m.skin : 'stock';
    const [a, b] = Array.isArray(m.abilities) ? m.abilities : [], ok = (x: unknown): x is AbilityId => typeof x === 'string' && Object.hasOwn(ABILITIES, x) && isFree(x as AbilityId);
    const name = this.nameFor(account, m.name);
    const free: [AbilityId, AbilityId] = ok(a) && ok(b) && a !== b ? [a, b] : ['dash', 'blink'];
    return {
      name, look: cleanLook(look, owned), tokens: entry, gear: (gun && !gun.safe ? saleValue(gun.weapon.id) : 0) + (taken && !taken.safe ? abilitySale(taken.ability) : 0) + (armor ? armorSale(armor.id, armor.points) : 0), armor, supplies, weapon: stored ?? { id: base, skin }, base: { id: base, skin },
      protected: !!gun?.safe, protectedAbility: !!taken?.safe,
      abilities: found ? [free[0], found] : free, league: account === null ? null : accounts.badge(account), levels: account === null ? null : accounts.levels(account),
    };
  }

  /** Sessions that have been closed: their bits leave the match, just as with the button, and then their connections end. */
  disconnect(sessions: string[]) {
    if (!sessions.length) return;
    for (const room of this.rooms.values()) for (const p of room.players) if (p.session !== null && sessions.includes(p.session)) room.receive(p, { t: 'leave' });
    for (const s of sessions) for (const cut of this.cuts.get(s) ?? []) cut();
  }

  /** When the host has put everybody back to zero, the matches from before end, of guests too, and how others ended is forgotten: what people carry there would bring back what has gone. */
  private startOver() {
    const era = this.accounts.resets(); if (era === this.era) return; this.era = era;
    this.lobbies.clear('no_room'); for (const room of this.rooms.values()) room.abandon(); this.rooms.clear();
    for (const list of [this.lost.accounts, this.lost.guests]) for (const k of [...list.keys()]) list.delete(k);
  }

  /** The host has done something to an account from another program. Whoever has lost the session leaves, and whoever has another name shows it without leaving. */
  refresh() {
    this.startOver();
    const players = [...this.rooms.values()].flatMap((room) => [...room.players].map((p) => ({ room, p }))), open = new Set([...this.cuts.keys(), ...players.flatMap(({ p }) => p.session ?? [])]);
    this.disconnect([...open].filter((s) => !this.accounts.hasSession(s)));
    for (const { room, p } of players) { const name = p.account === null ? null : this.accounts.nameOf(p.account); if (name !== null && name !== p.bit.name) room.rename(p, name); }
    for (const k of this.lost.accounts.keys()) if (this.accounts.nameOf(k as number) === null) this.forget(k);
    this.telemetry?.forgetMissing((id) => this.accounts.nameOf(id) !== null);
  }

  connect(ws: WebSocket, req: IncomingMessage, address: string, session: Session | null) {
    // First of all: an error without a listener would take the whole server down.
    ws.on('error', () => ws.terminate());
    const refuse = (code: Refused) => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'error', code } satisfies ServerMessage)); ws.close(4000); };
    if (!this.connections.take(address)) { this.onCrowded(); refuse('full'); return; }
    const line = { ws, quiet: 0 }; this.lines.add(line); ws.on('pong', () => { line.quiet = 0; });
    const code = new URL(req.url ?? '/', 'http://x').searchParams.get('room');
    let seat: { room: Room; player: Player } | null = null, waiter: Waiter | null = null, chosen: Join | null = null, /** What it chose has not been used yet. */ waits = false, budget = MESSAGES_PER_SECOND, refill = Date.now();
    let account = session?.account ?? null;
    const deadline = setTimeout(() => { if (!seat) refuse('bad_join'); }, JOIN_DEADLINE_MS);
    const cut = () => refuse('kicked'), cuts = session ? this.cuts.get(session.id) ?? new Set() : null;
    if (session && cuts) this.cuts.set(session.id, cuts.add(cut));
    const playing = session ? this.accounts.follow(session) : () => {};

    /**
     * Another life with what it chose. What is stored is only for the first one, unless it is still protected when the next one starts or it is asked for again: taking
     * something that can be lost is a choice of each time.
     */
    const restart = ({ room, player }: { room: Room; player: Player }, m: Join, wanted: Wanted) => {
      const { stored, storedAbility, storedArmor: _, ...rest } = m, safe = (list: { id: number; until: number }[], id: unknown) => list.some((s) => s.id === id && this.accounts.isProtected(s)), id = player.account;
      const asked = Object.fromEntries((['stored', 'storedAbility', 'storedArmor'] as const).filter((k) => typeof wanted[k] === 'number' || (wanted[k] === null && !waits)).map((k) => [k, wanted[k]])), next: Join = { ...(waits ? m : { ...rest, ...(id !== null && safe(this.accounts.stored(id), stored) ? { stored: stored! } : {}), ...(id !== null && safe(this.accounts.storedAbilities(id), storedAbility) ? { storedAbility: storedAbility! } : {}) }), ...asked };
      room.again(player, this.spawnOptions(id, next, wanted, room.isPrivate, room.mode)); waits = false;
    };
    const join = (m: Join) => {
      if (m.v !== PROTOCOL) { refuse('version'); return; }
      // It may have been less than a second ago.
      this.startOver();
      // The account may have been deleted since the connection was opened.
      if (account !== null && this.accounts.nameOf(account) === null) account = null;
      let back = this.absent(account, m.resume);
      // A page with a token from another life has been left behind: what there is now belongs to another page, which is there with it.
      if (back && m.resume && back.player.ws && m.resume !== back.player.resume && m.resume !== back.player.before) { refuse('elsewhere'); return; }
      // Whoever has nothing left to play in another match can go straight to their friends. Whoever has, goes back to it: the page says that it is not the one they asked for.
      const team = m.friends === undefined ? null : this.friends.find(m.friends);
      if (back && team && back.player.bit.gone && back.player.friends !== team.code && typeof m.resume !== 'string') {
        const { room, player } = back; back = null;
        if (player.ws) { room.send(player, { t: 'error', code: 'elsewhere' }); player.ws.close(4001); } room.receive(player, { t: 'leave' });
      }
      // What a guest carried may be waiting under the token to return. If it asks for it, it has not seen the end of that life.
      const haul = account === null ? this.haul(m.resume) : null, named = code?.toUpperCase() ?? '', lobby = named ? this.lobbies.private.get(named) ?? null : m.mode === 'elimination' && !team ? this.lobbies.public : null;
      // Whoever has read how their life ended can go to play something else, and nobody lives twice in an elimination.
      if (back && back.player.bit.gone && !back.player.unseen && typeof m.resume !== 'string' && (lobby || back.room.mode === 'elimination')) { const { room, player } = back; back = null; if (player.ws && player.ws !== ws) { room.send(player, { t: 'error', code: 'elsewhere' }); player.ws.close(4001); } room.receive(player, { t: 'leave' }); }
      if (back) {
        // Until a new life starts, what it has chosen is still to be used.
        chosen = m; waits = true; seat = back; back.player.session = session?.id ?? null; const returns = typeof m.resume === 'string'; back.room.attach(back.player, ws, account === null ? m.resume! : null); this.tellUpdate(back.room, back.player);
        const { bit } = back.player; if (!bit.gone) { waits = false; return; }
        // The life ended while nobody was connected, or its end was sent to a connection that was already dead, or another tab was looking at the final screen. Only in the
        // last case start a new one here: a page that returns has not seen the end, because after seeing it there is nothing to return to.
        const end = back.player.unseen || returns ? this.stillGood(back.room.ending(back.player)) : null;
        if (end) back.room.send(back.player, end); else if (this.updating) refuse('updating'); else restart(back, m, m);
        return;
      }
      // The match of this guest ended while it was away, perhaps because the server stopped.
      if (haul) { ws.send(JSON.stringify(haul)); ws.close(1000); return; }
      // It comes back too late: before anything else it has to know what happened.
      const who = account ?? m.resume, late = typeof m.resume === 'string' ? this.lostOf(who!).get(who!) : undefined; if (late) { ws.send(JSON.stringify(this.stillGood(late.end))); ws.close(1000); return; }
      if (this.updating) { refuse('updating'); return; }
      if (m.friends !== undefined && !team) { refuse('no_team'); return; }
      if (lobby) { if (!this.joins.ok(address) || !this.hasRoom(address) || (!lobby.code && !this.fits(false, '', 'elimination'))) refuse('full'); else wait(m, lobby); return; }
      const room = !this.joins.ok(address) || !this.hasRoom(address) ? 'full' : team ? this.meet(team) : this.pick(code, typeof m.resume === 'string');
      if (typeof room === 'string') { refuse(room); return; }
      const crew = team ? this.friends.enter(team, room) : 0;
      enter(m, room, team?.code ?? null, crew);
    };
    const enter = (m: Join, room: Room, friends: string | null, crew: number) => {
      chosen = m;
      seat = { room, player: room.join(ws, { account, session: account !== null ? session!.id : null, address, collection: account !== null ? this.accounts.collection(account) : new Set(['pistol:stock', 'knife:stock']), friends }, { ...this.spawnOptions(account, m, m, room.isPrivate, room.mode), crew }) };
    };
    /** Until it starts, nothing is taken out of the account. */
    const wait = (m: Join, lobby: Lobby) => {
      const name = this.nameFor(account, m.name), who: Waiter = { account, address, name, say: (said) => { if (ws.readyState === 1) ws.send(JSON.stringify(said)); }, refuse: (why) => { waiter = null; this.entries.delete(who); refuse(why); } };
      const no = this.lobbies.enter(lobby, who); if (no) { refuse(no); return; }
      waiter = who; this.entries.set(who, (room) => {
        waiter = null; this.entries.delete(who); if (ws.readyState !== 1) return;
        // Meanwhile they may have gone to play with another page, or the account may be gone.
        if (account !== null && this.accounts.nameOf(account) === null) account = null;
        if (account !== null && this.absent(account, undefined)) { refuse('elsewhere'); return; }
        // Something that is wrong with one of them is not to leave the rest without a match.
        try { enter({ ...m, name }, room, null, 0); } catch (e) { console.error('Somebody could not go into an elimination:', e); refuse('kicked'); }
      });
    };
    const stopWaiting = () => { if (!waiter) return; const who = waiter; waiter = null; this.entries.delete(who); this.lobbies.leave(who); };

    const receive = (m: ClientMessage) => {
      if (waiter) { if (m.t === 'leave') { stopWaiting(); ws.close(1000); } else if (m.t === 'start') this.lobbies.go(waiter); return; }
      if (!seat) { if (m.t === 'join') { clearTimeout(deadline); join(m); } return; }
      const { room, player } = seat;
      // After leaving, being replaced by another tab or closing the server, this connection has no say.
      if (player.ws !== ws || !room.players.has(player)) return;
      playing();
      // Nobody comes back to an elimination: asking for it would only take things out of the inventory.
      if (m.t === 'again' && room.mode === 'elimination') return;
      if (m.t === 'again') { this.startOver(); if (!room.players.has(player)) return; if (this.updating && player.bit.gone) { refuse('updating'); return; } if (player.bit.gone && chosen) restart(seat, chosen, m); } else { room.receive(player, m); if (m.t === 'leave') ws.close(1000); }
    };
    const spend = () => { const now = Date.now(); budget = Math.min(MESSAGES_PER_SECOND, budget + ((now - refill) / 1000) * MESSAGES_PER_SECOND) - 1; refill = now; if (budget < -MESSAGES_PER_SECOND) refuse('kicked'); return budget >= 0; };
    // No browser sends these.
    ws.on('ping', spend);
    ws.on('message', (raw, binary) => {
      line.quiet = 0;
      // Messages still arrive while a connection is being closed. They no longer count.
      if (this.closed || ws.readyState !== 1) return;
      // Players only send text. Binary messages are ignored, but they count: a flood of them is still a flood.
      if (!spend() || binary) return;
      let m: unknown; try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      // A message nobody foresaw must only cost its sender the connection.
      try { receive(m as ClientMessage); } catch (e) { console.error('Connection closed by a message:', e); refuse('kicked'); }
    });
    ws.on('close', (closed) => {
      clearTimeout(deadline); stopWaiting(); this.lines.delete(line); this.connections.leave(address);
      cuts?.delete(cut); if (session && !cuts?.size) this.cuts.delete(session.id);
      if (seat && seat.room.players.has(seat.player)) seat.room.detach(seat.player, ws, closed);
    });
  }

  close() { this.closed = true; clearTimeout(this.timer); clearTimeout(this.ender); clearInterval(this.watch); this.lobbies.clear('updating'); for (const r of this.rooms.values()) r.close(); this.rooms.clear(); this.friends.sweep(this.rooms); }
}

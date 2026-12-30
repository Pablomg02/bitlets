import { randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { WebSocket } from 'ws';
import {
  ABILITIES, BASE_WEAPONS, PROTOCOL, TICK_RATE, isEntry,
  type AbilityId, type ClientMessage, type ServerMessage, type SpawnOptions, type WeaponId,
} from '@bitlets/shared';
import { Limiter, Places } from '../api/limiter.ts';
import { networksOf } from '../api/request.ts';
import type { Config } from '../config.ts';
import { cleanLook, type Accounts, type Ending } from '../storage/accounts.ts';
import { isNewName } from '../storage/names.ts';
import { readable } from '../storage/passwords.ts';
import type { Session } from '../storage/sessions.ts';
import type { Telemetry } from '../telemetry/telemetry.ts';
import { Room, summaryOf, type Player, type RoomHost } from './room.ts';

/** Private rooms one address may have open at once: itself and, over IPv6, the /56 and the /48 it is in. With as much room as in other limits, one person could take them all. */
const ROOMS_PER_ADDRESS = [2, 2, 4];
/** Codes of private rooms that do not exist, for an address in ten minutes. Enough for a link that was copied badly, and centuries to find a room by trying. */
const WRONG_CODES = 20;
/** Times a minute that an address may enter a match, for each connection it may have. Each one takes a bot out and puts another in, which is work for the matches. */
const JOINS_PER_CONNECTION = 5;
const MINUTE = 60_000, EMPTY_ROOM_MS = MINUTE, JOIN_DEADLINE_MS = 5000, MESSAGES_PER_SECOND = 90;
type Refused = Extract<ServerMessage, { t: 'error' }>['code'];
type Join = Extract<ClientMessage, { t: 'join' }>;

/** Every match running on this server, and the way into them. */
export class Rooms implements RoomHost {
  readonly rooms = new Map<string, Room>();
  private config: Config;
  private accounts: Accounts;
  private telemetry: Telemetry | null;
  private connections: Places; private joins: Limiter; private wrongCodes = new Limiter(WRONG_CODES, 10 * MINUTE, Date.now);
  /** How to cut every connection opened with a session, by session. */
  private cuts = new Map<string, Set<() => void>>();
  private timer: NodeJS.Timeout;
  private last = performance.now();
  private debt = 0;
  private closed = false;
  /** Average milliseconds of work per tick, for the health report. */
  load = 0;

  constructor(config: Config, accounts: Accounts, telemetry: Telemetry | null) {
    this.config = config; this.accounts = accounts; this.telemetry = telemetry; this.connections = new Places(config.maxPerAddress); this.joins = new Limiter(JOINS_PER_CONNECTION * config.maxPerAddress, MINUTE, Date.now);
    this.timer = setTimeout(() => this.advance(), 0);
  }

  get playerCount() { let n = 0; for (const r of this.rooms.values()) n += r.players.size; return n; }

  /**
   * Fixed steps whatever the timer does. After a long pause the matches slow down instead of racing to catch up. It wakes up just when the
   * next step is due: what the snapshots come early or late, the players see as delay.
   */
  private advance() {
    const now = performance.now(), step = 1000 / TICK_RATE;
    this.debt = Math.min(this.debt + now - this.last, step * 8); this.last = now;
    while (this.debt >= step) {
      this.debt -= step;
      const t = performance.now();
      for (const [code, r] of this.rooms) {
        try { r.tick(); } catch (e) { console.error(`Room ${code} closed by an error:`, e); r.close(); this.rooms.delete(code); continue; }
        if (!r.players.size && Date.now() - r.emptySince > EMPTY_ROOM_MS) this.rooms.delete(code);
      }
      this.load += (performance.now() - t - this.load) * 0.02;
    }
    if (!this.closed) this.timer = setTimeout(() => this.advance(), Math.ceil(step - this.debt));
  }

  /* ---------- Rooms ---------- */
  open(isPrivate: boolean, owner = ''): Room | null {
    const { maxRooms } = this.config; if (this.closed || this.rooms.size >= maxRooms) return null;
    if (isPrivate) {
      // Some room is always left for public matches, so nobody can close the server by opening private ones.
      const all = [...this.rooms.values()].filter((r) => r.isPrivate), kept = maxRooms > 1 ? Math.max(1, Math.floor(maxRooms / 4)) : 0;
      if (all.length >= maxRooms - kept || networksOf(owner).some((net, i) => all.filter((r) => networksOf(r.owner).includes(net)).length >= ROOMS_PER_ADDRESS[i]!)) return null;
    }
    let code = readable(6); while (this.rooms.has(code)) code = readable(6);
    const room = new Room(code, isPrivate, owner, this.config.roomSize, randomInt(2 ** 31), this, this.telemetry);
    this.rooms.set(code, room);
    return room;
  }
  private pick(code: string | null, address: string): Room | Refused {
    if (code) {
      // Once it has tried too many, not even a right one works: it would tell which one was right.
      const r = this.wrongCodes.used(address) < 1 ? this.rooms.get(code.toUpperCase()) : null; if (r === null) return 'slow_down';
      if (!r) this.wrongCodes.ok(address); return !r ? 'no_room' : r.full ? 'full' : r;
    }
    const open = [...this.rooms.values()].filter((r) => !r.isPrivate && !r.full).sort((a, b) => b.players.size - a.players.size)[0];
    return open ?? this.open(false) ?? 'full';
  }
  playing(account: number): boolean { return !!this.find((p) => p.account === account); }
  private find(test: (p: Player) => boolean): { room: Room; player: Player } | null {
    for (const room of this.rooms.values()) for (const player of room.players) if (test(player)) return { room, player };
    return null;
  }

  /* ---------- RoomHost ---------- */
  bring(p: Player, tokens: number) { return p.account === null ? tokens === 0 : this.accounts.bring(p.account, tokens); }
  finish(p: Player, ending: Ending, tokens: number, counts: boolean) {
    // Private rooms are for fun: whatever was brought in comes back, and nothing else is saved.
    if (!counts) { if (p.account !== null && p.bit.life.brought) this.accounts.refund(p.account, p.bit.life.brought); return { saved: false, balance: null }; }
    if (p.account !== null) { this.accounts.record(p.account, { life: p.bit.life, ending, tokens }); return { saved: true, balance: this.accounts.balance(p.account) }; }
    // Nothing is kept for an account that cannot be created, or to give it nothing.
    if (ending !== 'uploaded' || tokens < 1 || !this.config.allowSignup) return { saved: false, balance: null };
    // Always the token that the browser already has for returning to its match, and never a new one: that would be lost with the message if the connection is down, and a
    // connection can be down for a while before anyone notices. The browser tries to return, and finds the haul, as `join` does below. Each life has its own token.
    this.accounts.claims.keep(p.resume, { tokens, life: p.bit.life });
    return { saved: false, balance: null, claim: p.resume };
  }

  /* ---------- Connections ---------- */
  /** Checks what the player chose. Anything missing or not allowed falls back to the basics. */
  private spawnOptions(account: number | null, m: Pick<Join, 'weapon' | 'abilities' | 'look' | 'name'>): SpawnOptions {
    const base = (BASE_WEAPONS as readonly string[]).includes(m.weapon), kept = account !== null && !base && typeof m.weapon === 'string' ? this.accounts.protectedWeapon(account, m.weapon) : undefined;
    const [a, b] = Array.isArray(m.abilities) ? m.abilities : [], ok = (x: unknown): x is AbilityId => typeof x === 'string' && Object.hasOwn(ABILITIES, x);
    let name = account !== null ? this.accounts.nameOf(account)! : isNewName(m.name) ? m.name : `Guest-${randomInt(1000, 9999)}`;
    if (account === null && this.accounts.exists(name)) name = `${[...name].slice(0, 11).join('')}-${randomInt(1000, 9999)}`;
    return {
      name, look: cleanLook(m.look), weapon: { id: base || kept ? m.weapon : ('pistol' satisfies WeaponId), skin: kept?.skin ?? 'stock' }, protected: !!kept,
      abilities: ok(a) && ok(b) && a !== b ? [a, b] : ['dash', 'blink'],
    };
  }

  /** Sessions that have been closed: their bits leave the match, just as with the button, and then their connections end. */
  disconnect(sessions: string[]) {
    if (!sessions.length) return;
    for (const room of this.rooms.values()) for (const p of room.players) if (p.session !== null && sessions.includes(p.session)) room.receive(p, { t: 'leave' });
    for (const s of sessions) for (const cut of this.cuts.get(s) ?? []) cut();
  }

  connect(ws: WebSocket, req: IncomingMessage, address: string, session: Session | null) {
    // First of all: an error without a listener would take the whole server down.
    ws.on('error', () => ws.terminate());
    const refuse = (code: Refused) => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'error', code } satisfies ServerMessage)); ws.close(4000); };
    if (!this.connections.take(address)) { refuse('full'); return; }
    const code = new URL(req.url ?? '/', 'http://x').searchParams.get('room');
    let seat: { room: Room; player: Player } | null = null, chosen: Join | null = null, budget = MESSAGES_PER_SECOND, refill = Date.now();
    let account = session?.account ?? null;
    const deadline = setTimeout(() => { if (!seat) refuse('bad_join'); }, JOIN_DEADLINE_MS);
    const cut = () => refuse('kicked'), cuts = session ? this.cuts.get(session.id) ?? new Set() : null;
    if (session && cuts) this.cuts.set(session.id, cuts.add(cut));
    const playing = session ? this.accounts.follow(session) : () => {};

    const restart = ({ room, player }: { room: Room; player: Player }, m: Join, wanted: number) => {
      const entry = isEntry(wanted) && this.bring(player, wanted) ? wanted : 0;
      room.again(player, { ...this.spawnOptions(account, m), tokens: entry });
    };
    const join = (m: Join) => {
      if (m.v !== PROTOCOL) { refuse('version'); return; }
      // The account may have been deleted since the connection was opened.
      if (account !== null && this.accounts.nameOf(account) === null) account = null;
      const back = account !== null ? this.find((p) => p.account === account) : typeof m.resume === 'string' ? this.find((p) => p.account === null && p.resume === m.resume) : null;
      // What a guest carried may be waiting under the token to return. If it asks for it, it has not seen the end of that life.
      const kept = account === null ? this.accounts.claims.find(m.resume) : null;
      const haul: ServerMessage | null = kept && { t: 'end', how: 'uploaded', saved: false, balance: null, claim: m.resume!, summary: summaryOf(kept.life, kept.tokens) };
      if (back) {
        chosen = m; seat = back; back.player.session = session?.id ?? null; back.room.attach(back.player, ws);
        const { bit, unseen } = back.player; if (!bit.gone) return;
        // The life ended while nobody was connected, or its end was sent to a connection that was already dead, or another tab was looking at the final screen. Only in the
        // last case start a new one here.
        const end = unseen ?? haul;
        if (end) { back.room.send(back.player, end); back.player.unseen = null; } else restart(back, m, m.entry);
        return;
      }
      // The match of this guest ended while it was away, perhaps because the server stopped.
      if (haul) { ws.send(JSON.stringify(haul)); ws.close(1000); return; }
      const entry = isEntry(m.entry) ? m.entry : 0, room = this.joins.ok(address) ? this.pick(code, address) : 'slow_down';
      if (typeof room === 'string') { refuse(room); return; }
      const paid = entry > 0 && account !== null && this.accounts.bring(account, entry) ? entry : 0;
      chosen = m;
      seat = { room, player: room.join(ws, { account, session: account !== null ? session!.id : null, address, collection: account !== null ? this.accounts.collection(account) : new Set(['pistol:stock', 'knife:stock']) }, { ...this.spawnOptions(account, m), tokens: paid }) };
    };

    const receive = (m: ClientMessage) => {
      if (!seat) { if (m.t === 'join') { clearTimeout(deadline); join(m); } return; }
      const { room, player } = seat;
      // After leaving, being replaced by another tab or closing the server, this connection has no say.
      if (player.ws !== ws || !room.players.has(player)) return;
      playing();
      if (m.t === 'again') { if (player.bit.gone && chosen) restart(seat, chosen, m.entry); } else { room.receive(player, m); if (m.t === 'leave') ws.close(1000); }
    };
    ws.on('message', (raw, binary) => {
      const now = Date.now(); budget = Math.min(MESSAGES_PER_SECOND, budget + ((now - refill) / 1000) * MESSAGES_PER_SECOND); refill = now;
      // Messages still arrive while a connection is being closed. They no longer count.
      if (this.closed || ws.readyState !== 1) return;
      // Players only send text. Binary messages are ignored, but they count: a flood of them is still a flood.
      if (--budget < 0 || binary) { if (budget < -MESSAGES_PER_SECOND) refuse('kicked'); return; }
      let m: unknown; try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      // A message nobody foresaw must only cost its sender the connection.
      try { receive(m as ClientMessage); } catch (e) { console.error('Connection closed by a message:', e); refuse('kicked'); }
    });
    ws.on('close', () => {
      clearTimeout(deadline); this.connections.leave(address);
      cuts?.delete(cut); if (session && !cuts?.size) this.cuts.delete(session.id);
      if (seat && seat.room.players.has(seat.player)) seat.room.detach(seat.player, ws);
    });
  }

  close() { this.closed = true; clearTimeout(this.timer); for (const r of this.rooms.values()) r.close(); this.rooms.clear(); }
}

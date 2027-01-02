import type { WebSocket } from 'ws';
import {
  COMING_BACK, Lens, PRESS, PROTOCOL, RESUME_SECONDS, SNAPSHOT_RATE, Sim, SnapshotWriter, TICK_RATE, MAX_HP, abilityOut, abilitySale, armorSale, clamp, foundOf, fullHp, hasSupplies, isBare, isStorable, makePeace, noSupplies, saleValue, suppliesOut, suppliesValue,
  type AbilityId, type Bit, type BotChoice, type ClientMessage, type Held, type InputTick, type Life, type Lost, type MatchSummary, type NoticeCode, type Outfit, type ServerMessage, type SpawnOptions, type WeaponId, type WeaponSkin, type Unlock, type Supplies, type Worn,
  WARES, bestMk, infoOf, refundOf,
} from '@bitlets/shared';
import { ELIMINATION, aliveIn, type Mode } from '@bitlets/shared';
import { networksOf } from '../api/request.ts';
import type { Ending } from '../storage/accounts.ts';
import { noMarks, type Marks } from '../storage/armories.ts';
import { newToken } from '../storage/passwords.ts';
import type { Telemetry } from '../telemetry/telemetry.ts';

const TICKS_PER_SNAPSHOT = TICK_RATE / SNAPSHOT_RATE;
/** Inputs waiting to be applied. More than this means a stalled or cheating client: the oldest are skipped. */
const MAX_QUEUE = 12;
const SPARE_INPUTS = 1;
/** Ticks without inputs after which there is a cut, or a hidden tab: the bit stands still instead of repeating the last one. */
const SILENT = TICK_RATE;
/** Ticks after a cut in which what arrives was pressed before it. It comes all together, and it is thrown away. */
const LUMP = TICK_RATE / 4;
const SPECTATE_SECONDS = 90;
/** How long those who are out of an elimination can stay once it is over. */
const OVER_SECONDS = 20;
/** Bytes waiting to leave a connection from which it is not keeping up. About five seconds of snapshots. */
const MAX_BACKLOG = 8 * 1024;
/** What a browser closes with when it leaves the page. */
const GOING_AWAY = 1001;
/** With this much, nobody is reading at the other end, and the answers to what they ask for would pile up here. They have the usual time to come back. */
const DEAF_BACKLOG = 64 * 1024;
/** Looking the same way, without moving or firing. */
const still = ([, , a]: InputTick): InputTick => [0, 0, a, 0];
/** Used when no input has arrived: keep walking and firing, but do not press an ability twice. */
const repeat = ([x, y, a, press]: InputTick): InputTick => [x, y, a, press & PRESS.fire];

type End = Extract<ServerMessage, { t: 'end' }>;

export interface Player {
  ws: WebSocket | null; bit: Bit; account: number | null;
  /** The place counts against the networks it came from, even while away or after coming back. */
  readonly address: string; readonly networks: readonly string[];
  /** The session it plays with, also while the connection is down: closing the session ends the match. */
  session: string | null;
  /** The invitation it came with. */
  friends: string | null;
  queue: InputTick[]; seq: number; ack: number; last: InputTick;
  /** The tick in which the last input arrived, and until which one nothing it says counts. */
  heard: number; deaf: number;
  /** The shortest the queue has been lately. Anything above zero is delay the player feels for no reason. */
  slack: number;
  known: Set<number>; writer: SnapshotWriter | null; resume: string; /** The token it came back with, until it shows that it has the new one: the message with it may get lost in another cut. */ before: string | null; awaySince: number | null; endedAt: number | null;
  /** The end of its life, until it starts another one, and whether the page has still to say that it has arrived: a line that is dead looks open for a while. */
  end: End | null; unseen: boolean; /** What it lost with that life. */ left: Lost | null;
  /** Everything the account had held before, to announce discoveries. */
  collection: Set<string>; discovered: { weapon: WeaponId; skin: WeaponSkin }[];
  /** What of what this life came in with had been bought in the armoury. */
  marks: Marks;
  /** Who it follows once it is out of an elimination. */
  watches: Bit | null;
  /** How many lives it has started since it came in, and whether it has uploaded in one. It goes with the connection. */
  lives: number; uploaded: boolean;
}
/** How a life starts. */
export interface Spawn extends SpawnOptions { marks?: Marks }

/** The weapon that goes with a bit when it uploads, in its hands or on its back. A protected one is already in the account, and so are the basic ones. The one that a bug lent stays on the island. */
export const weaponOut = (b: Bit): Held | null => { const w = foundOf(b); return w && !w.given && !b.protected && isStorable(w.id) ? { id: w.id, skin: w.skin, ...(w.trait ? { trait: w.trait } : {}) } : null; };
/** The armour that goes with it, in whole points. */
export const armorOut = ({ armor }: Bit): Worn | null => armor && { id: armor.id, points: Math.floor(armor.points) };
/** What all that goes to the inventory would sell for, which counts as taken home. Bots have already sold their weapon, and keep nothing. */
const gearWorth = (b: Bit) => { if (b.bot) return 0; const w = weaponOut(b), a = abilityOut(b), worn = armorOut(b); return (w ? saleValue(w.id) : 0) + (a ? abilitySale(a) : 0) + (worn ? armorSale(worn.id, worn.points) : 0) + suppliesValue(suppliesOut(b)); };
/** What goes with a bit that is deleted, besides its tokens. What a bug had lent was never theirs. */
const lostWith = (b: Bit): Lost => { const weapon = weaponOut(b), ability = abilityOut(b), armor = armorOut(b), supplies = suppliesOut(b); return { ...(weapon ? { weapon } : {}), ...(ability ? { ability } : {}), ...(armor && armor.points > 0 ? { armor } : {}), ...(hasSupplies(supplies) ? { supplies } : {}) }; };
/** How much health whoever deleted it has left, in percent. It is always the last one that hurt it. */
const leftTo = ({ quarrel }: Bit) => { const o = quarrel?.with; return o && !o.gone && o.hp > 0 ? { hp: Math.min(100, Math.ceil((o.hp / (o.kind === 'bit' ? MAX_HP : fullHp(o))) * 100)) } : {}; };
/** How well whoever deleted it knows that weapon, unless it is a bot or hides. */
const knows = ({ levels }: Bit, w: WeaponId) => { const mastery = levels && !levels.hides ? levels.weapons[w] : 0; return mastery ? { mastery } : {}; };
/** What the player reads about a life that has ended. */
export function summaryOf(life: Life, tokens: number, lost = 0, discovered: MatchSummary['discovered'] = []): MatchSummary {
  const best = Object.entries(life.weapons).sort((a, b) => b[1].kills - a[1].kills)[0];
  return {
    seconds: life.seconds, kills: life.kills, bugs: Object.values(life.bugs).reduce((n, v) => n + v, 0), tokens, lost, brought: life.brought,
    bestWeapon: best && best[1].kills ? (best[0] as WeaponId) : null, discovered,
  };
}

/** What a room needs from the rest of the server. */
export interface RoomHost {
  /** Saves a finished life, and what goes to the inventory when it was uploaded, and returns what to tell the player. */
  finish(player: Player, ending: Ending, tokens: number, counts: boolean, room: Room): Omit<End, 't' | 'how' | 'by' | 'cut' | 'summary' | 'lent'>;
  /** Somebody who came with an invitation is no longer in the match. */
  left?(player: Player): void;
  /** Somebody who has not come back in time does not know yet how it ended. */
  missed?(player: Player, end: End, room: Room): void;
  /** The invitation of somebody who comes back to their bit after giving up their place, if there is still one. */
  back?(player: Player): string | null;
}

export class Room {
  readonly code: string;
  readonly isPrivate: boolean;
  readonly mode: Mode;
  /** The code to come back to a private elimination: that of its waiting room, which is there for the next one too. */
  invite: string | null = null;
  /** Where the request for a private room came from. */
  readonly owner: string;
  readonly sim: Sim;
  /** How many times everybody had started over when it was opened. */
  era = 0;
  readonly players = new Set<Player>();
  emptySince: number;
  private host: RoomHost;
  private size: number;
  private ticks = 0;
  private telemetry: Telemetry | null;
  /** When an elimination ended. */
  private over: number | null = null;

  constructor(code: string, isPrivate: boolean, owner: string, size: number, seed: number, host: RoomHost, telemetry: Telemetry | null, bots: BotChoice = 'mixed', mode: Mode = 'king') {
    this.code = code; this.isPrivate = isPrivate; this.mode = mode; this.owner = owner; this.size = mode === 'elimination' ? Math.min(size, ELIMINATION.size) : size; this.host = host; this.emptySince = Date.now();
    const t = this.telemetry = isPrivate ? null : telemetry;
    this.sim = new Sim({
      seed, bots, mode,
      events: {
        // The last one is what stays on the screen, and that a weapon is lent matters more than that it is new.
        notice: (b, code, p) => { const pl = this.playerOf(b); if (pl) { if (code === 'lent_weapon') this.discover(pl); this.send(pl, { t: 'notice', code, ...(p ? { p } : {}) }); if (code === 'took_weapon' || code === 'bought') this.discover(pl); } },
        deleted: (b, by, lost) => {
          const home = b.life.round?.home ?? 0; t?.deleted(b, by, this.sim.time); if (b.life.round) t?.round(b, home); else t?.life(b, by ? 'deleted' : 'left', 0, lost);
          const pl = this.playerOf(b);
          if (pl && b.life.round) pl.watches = by?.kind === 'bit' && !by.bit.gone ? by.bit : this.closest(b);
          if (pl) this.end(pl, 'deleted', home, lost, by?.kind === 'edge' ? { edge: 1 } : by?.kind === 'bit' ? { bit: by.bit.name, weapon: by.weapon, ...knows(by.bit, by.weapon), ...leftTo(b) } : by?.kind === 'bug' ? { bug: by.bug, ...leftTo(b) } : by ? { vest: 1 } : undefined);
        },
        uploaded: (b, tokens) => { if (b.life.round) { t?.round(b, tokens + gearWorth(b)); if (b.life.round.place === 1) this.finished(b); } else t?.life(b, 'uploaded', tokens + gearWorth(b), tokens); const pl = this.playerOf(b); if (pl) { if (b.life.round) pl.watches = this.closest(b); this.end(pl, 'uploaded', tokens, 0); } },
        shot: (b, w) => t?.shot(b, w), hit: (b, w, d) => t?.hit(b, w, d), ability: (b, a) => t?.ability(b, a), bought: (b, i, p) => t?.bought(b, i, p), flow: (s, n, bot) => t?.flow(s, n, bot),
        sample: (b, z) => t?.sample(b, z, this.playerOf(b)?.account ?? null),
      },
    });
    if (mode === 'king') this.sim.fillWithBots(size, true);
  }

  /* ---------- Eliminations ---------- */
  /** Everybody who was waiting is on the coast: bots take the places that are left, and the door closes. */
  begin() { this.sim.fillWithBots(this.size); this.sim.begin(); }
  /** Nobody else can come in, so once everybody has gone there is nothing to keep it for. */
  get isSpent() { return this.mode === 'elimination' && !this.players.size; }
  /** It has its winner, and whoever is still here only looks. */
  get isOver() { return this.over !== null; }
  private finished(winner: Bit) { this.over = Date.now(); for (const p of this.players) if (p.bit !== winner) this.send(p, { t: 'notice', code: 'round_winner', p: { name: winner.name } }); }
  private closest(to: Bit): Bit | null { return aliveIn(this.sim).filter((b) => b !== to).sort((a, b) => Math.hypot(a.x - to.x, a.y - to.y) - Math.hypot(b.x - to.x, b.y - to.y))[0] ?? null; }
  /** Who somebody who is out looks at. When they fall too, whoever is closest to where they did. */
  private watchedBy(p: Player): Bit | null { if (this.mode === 'king' || !p.bit.gone) return null; if (p.watches?.gone) { const { quarrel } = p.watches, by = quarrel?.with; p.watches = by?.kind === 'bit' && !by.gone ? by : this.closest(p.watches) ?? p.watches; } return p.watches; }
  private watchNext(p: Player) { if (this.mode === 'king' || !p.bit.gone) return; const all = aliveIn(this.sim).sort((a, b) => a.id - b.id); p.watches = all.find((b) => b.id > (p.watches?.id ?? 0)) ?? all[0] ?? p.watches; }

  /** How many people fit besides the ones there are. */
  get places() { return this.mode === 'king' ? this.size - this.players.size : 0; }
  private playerOf(b: Bit) { if (b.bot) return null; for (const p of this.players) if (p.bit === b) return p; return null; }
  /** Tells the friends of a player what has happened to them. */
  private tell(p: Player, code: NoticeCode) { if (p.bit.crew) for (const o of this.players) if (o !== p && o.bit.crew === p.bit.crew) this.send(o, { t: 'notice', code, p: { name: p.bit.name } }); }
  send(p: Player, m: ServerMessage) { if (p.ws?.readyState !== 1) return; if (p.ws.bufferedAmount > DEAF_BACKLOG) p.ws.terminate(); else p.ws.send(JSON.stringify(m)); }

  /* ---------- Players ---------- */
  join(ws: WebSocket, who: { account: number | null; session: string | null; address: string; collection: Set<string>; friends?: string | null }, spawn: Spawn): Player {
    this.makeSpace();
    const bit = this.sim.spawn(spawn);
    const p: Player = { ws, bit, account: who.account, session: who.session, address: who.address, networks: networksOf(who.address), collection: who.collection, friends: who.friends ?? null, queue: [], seq: 0, ack: 0, last: [0, 0, 0, 0], heard: this.ticks, deaf: 0, slack: 0, known: new Set(), writer: null, resume: newToken(), before: null, awaySince: null, endedAt: null, end: null, unseen: false, left: null, discovered: [], watches: null, lives: 1, uploaded: false, marks: spawn.marks ?? noMarks };
    this.players.add(p);
    this.welcome(p, this.took(p, spawn)); this.discover(p); this.tell(p, 'friend_in');
    return p;
  }

  /**
   * Puts a returning player back in the same bit. The caller has checked that it is theirs. The connection from before may still look open, if it went silent: it no longer
   * counts, and neither does what it had on the way.
   */
  attach(p: Player, ws: WebSocket, token: string | null) {
    if (p.ws && p.ws !== ws) { this.send(p, { t: 'error', code: 'elsewhere' }); p.ws.close(4001); }
    Object.assign(p, { ws, awaySince: null, queue: [], seq: 0, ack: 0, last: still(p.last), heard: this.ticks, deaf: 0, known: new Set(), writer: null, resume: newToken(), before: token });
    // It left the page and its place went to whoever came next: there is one for it or it is not in the team any more.
    if (!p.friends && p.bit.crew) { p.friends = this.host.back?.(p) ?? null; if (!p.friends) { this.tell(p, 'friend_left'); p.bit.crew = 0; } }
    this.welcome(p, { back: 1 });
  }
  /** What its account has less of now. In a private match it is a copy. */
  private took(p: Player, { supplies = noSupplies(), weapon, armor }: SpawnOptions) {
    const wears: Outfit = { weapon: weapon && isStorable(weapon.id) ? weapon.id : null, armor: armor?.id ?? null, ...supplies }; if (p.account === null || this.isPrivate || isBare(wears)) return {};
    return { wears, ...(hasSupplies(supplies) ? { took: supplies } : {}) };
  }
  private welcome(p: Player, took: { took?: Supplies; wears?: Outfit; back?: 1 } = {}) { this.send(p, { t: 'welcome', v: PROTOCOL, id: p.bit.id, room: this.invite ?? this.code, private: this.isPrivate, mode: this.mode, guest: p.account === null, day: this.sim.day, resume: p.resume, ...(p.friends ? { friends: p.friends } : {}), ...took }); }

  /** A dropped connection leaves the bit standing, and vulnerable, for a while. If its life has ended, it only waits for whoever may not know. */
  detach(p: Player, ws: WebSocket, code: number) {
    if (p.ws !== ws) return;
    p.ws = null; p.awaySince = Date.now(); p.queue = []; p.last = still(p.last);
    // Every new connection needs a full first snapshot, even when it comes back to the same bit.
    p.writer = null; p.known.clear();
    if (p.bit.gone && code !== COMING_BACK && code !== 1006) this.drop(p);
    // A guest who has closed the page may not come back to that bit, and opening the link again brings another one: their place in the team has to be free. Reloading gives it back, if nobody has taken it.
    else if (code === GOING_AWAY && p.account === null) this.part(p);
  }
  private part(p: Player) { if (p.friends) { this.host.left?.(p); p.friends = null; } }

  /** With `knows` it has left on purpose, and there is nothing to tell it. */
  private drop(p: Player, knows = false) {
    this.sim.forfeit(p.bit); if (knows) p.unseen = false; this.tell(p, 'friend_left'); const end = p.unseen ? this.ending(p) : null; if (end) this.host.missed?.(p, end, this);
    this.players.delete(p); this.part(p); this.sim.remove(p.bit); if (this.mode === 'king') this.sim.fillWithBots(this.size);
    if (!this.players.size) this.emptySince = Date.now();
  }

  /** Makes room by removing the bot nobody will miss: one that is waiting to come back, or the furthest from every person. */
  private makeSpace() {
    if (this.sim.bits.length < this.size) return;
    let bot: Bit | undefined, farthest = -1;
    for (const b of this.sim.bits) {
      if (!b.bot || b.boss) continue;
      if (b.gone) { bot = b; break; }
      // The first wins a tie. As soon as one person is too close, this bot cannot win.
      let nearest = 1e8; // Above any distance on the island, also the score with nobody there.
      for (const { bit } of this.players) { nearest = Math.min(nearest, Math.hypot(bit.x - b.x, bit.y - b.y)); if (nearest <= farthest) break; }
      if (nearest > farthest) { bot = b; farthest = nearest; }
    }
    if (bot) this.sim.remove(bot);
  }

  receive(p: Player, m: ClientMessage) {
    const { sim } = this, b = p.bit;
    if (m.t !== 'leave' && m.t !== 'ping' && m.t !== 'seen' && m.t !== 'watch' && this.isLate(p)) { if (m.t === 'in' && Number.isSafeInteger(m.s) && m.s > p.seq) { p.seq = m.s; p.heard = this.ticks; } return; }
    switch (m.t) {
      case 'in': {
        if (!Array.isArray(m.q) || m.q.length > MAX_QUEUE || !Number.isSafeInteger(m.s) || m.s <= p.seq) return;
        const ok = m.q.every((i) => Array.isArray(i) && i.length === 4 && i.every(Number.isFinite)); if (!ok) return;
        p.seq = m.s; p.heard = this.ticks; p.before = null; p.queue.push(...m.q);
        if (p.queue.length > MAX_QUEUE) p.queue.splice(0, p.queue.length - MAX_QUEUE);
        return;
      }
      case 'use': sim.use(b); return;
      case 'deal': if (WARES.includes(m.ware)) sim.deal(b, m.ware); return;
      case 'upgrade': sim.upgrade(b, m); return;
      case 'buy': if (typeof m.item === 'string') sim.buy(b, m.item); return;
      case 'order': if (typeof m.item === 'string') sim.order(b, m.item); return;
      case 'patch': if (Number.isInteger(m.i)) sim.usePatch(b, m.i, Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x!, y: m.y! } : undefined); return;
      case 'upload': sim.toggleUpload(b); return;
      case 'peace': makePeace(sim, b); return;
      case 'watch': this.watchNext(p); return;
      case 'seen': if (b.gone) p.unseen = false; return;
      case 'leave': this.drop(p, !!p.ws); return;
      case 'ping': if (typeof m.n === 'number') this.send(p, { t: 'pong', n: m.n }); return;
    }
  }

  /** What was pressed before a cut and arrives after it. Whoever has never sent an input has not been cut. */
  private isLate(p: Player) { if (p.seq && this.ticks - p.heard > SILENT) p.deaf = this.ticks + LUMP; return this.ticks < p.deaf; }

  /** Back on the island after being deleted or uploading. The caller has checked the weapon, the abilities and the tokens. */
  again(p: Player, spawn: Spawn) {
    const b = p.bit; if (!b.gone || this.mode === 'elimination') return;
    b.weapon = spawn.weapon!; b.protected = spawn.protected ?? false; b.protectedAbility = spawn.protectedAbility ?? false; b.abilities = [...spawn.abilities!]; const told = () => [false, true].map((mine) => JSON.stringify(infoOf(b, mine))), before = told(); b.look = spawn.look ?? b.look; if (spawn.levels) b.levels = spawn.levels;
    // Whoever knows it as it was in the life before is told when they see it again, and only if it is anything new to them: telling the same twice would give away somebody who hides.
    const now = told(); for (const o of this.players) if (now[Number(o === p)] !== before[Number(o === p)]) o.known.delete(b.id);
    this.sim.place(b, spawn.tokens ?? 0, spawn.gear, spawn.base, spawn);
    p.lives++; p.endedAt = null; p.end = null; p.unseen = false; p.left = null; p.discovered = []; p.marks = spawn.marks ?? noMarks; p.queue = []; p.last = still(p.last); p.heard = this.ticks; p.deaf = 0; this.discover(p);
    // The one of the life before may have a haul waiting under it.
    p.before = p.resume; p.resume = newToken(); this.send(p, { t: 'resume', resume: p.resume, ...this.took(p, spawn) }); this.tell(p, 'friend_in');
  }

  /** Everybody hears the new name with the next snapshot, as if they had just met. */
  rename({ bit }: Player, name: string) { bit.name = name; for (const p of this.players) p.known.delete(bit.id); }

  private discover(p: Player) {
    for (const { id, skin } of new Set([p.bit.weapon, p.bit.base])) {
      const item = `${id}:${skin}`; if (p.collection.has(item)) continue;
      p.collection.add(item); p.discovered.push({ weapon: id, skin });
      this.send(p, { t: 'notice', code: 'discovered', p: { weapon: id, skin } });
    }
  }

  private end(p: Player, how: 'deleted' | 'uploaded', tokens: number, lost: number, by?: End['by'], cut = false) {
    p.endedAt = Date.now(); if (how === 'uploaded' && !this.isPrivate) { const back = refundOf(p.bit), mk = bestMk(p.bit); if (back) p.bit.life.refund = back; if (mk) p.bit.life.mk = mk; }
    const saved = this.host.finish(p, how === 'deleted' && !by ? 'left' : how, tokens, !this.isPrivate, this), summary = summaryOf(p.bit.life, tokens + (saved.weapon?.sold ?? 0) + (saved.ability?.sold ?? 0) + (saved.armor?.sold ?? 0), lost, p.discovered);
    p.end = { t: 'end' as const, how, ...(by ? { by } : {}), ...(cut ? { cut: 1 as const } : {}), ...(how === 'uploaded' && !this.isPrivate && foundOf(p.bit)?.given ? { lent: 1 as const } : {}), summary, ...(p.bit.life.round ? { of: p.bit.life.round.of, ...(p.bit.life.round.place ? { place: p.bit.life.round.place } : {}) } : {}), ...saved };
    p.left = how === 'deleted' ? lostWith(p.bit) : null; p.unseen = true; this.send(p, p.end);
    if (this.mode === 'king') this.telemetry?.visit(p.lives, p.uploaded, cut ? 'stopped' : how === 'deleted' && !by ? 'left' : how); p.uploaded ||= how === 'uploaded';
    if (saved.bonus) this.telemetry?.flow('bonus', saved.bonus, false); if (saved.refund) this.telemetry?.flow('refund', saved.refund, false); if (saved.prize) this.telemetry?.flow('prize', saved.prize, false); if (saved.daily) this.telemetry?.flow('daily', saved.daily, false);
    if (cut) return;
    if (how === 'uploaded') this.tell(p, 'friend_up'); else if (by) this.tell(p, 'friend_deleted');
  }

  /** How its last life ended, for whoever was not there to see it. */
  ending(p: Player): End | null { return p.end && { ...p.end, away: 1, ...(p.left ? { left: p.left } : {}) }; }
  /** The seconds that a bit without anybody is still going to wait. Null when its connection has gone quiet but nobody has given it up yet, and undefined when somebody is there. */
  waits(p: Player): number | null | undefined { return p.awaySince !== null ? Math.max(0, Math.floor(RESUME_SECONDS - (Date.now() - p.awaySince) / 1000)) : this.ticks - p.heard > SILENT ? null : undefined; }

  /* ---------- Time ---------- */
  tick() {
    for (const p of this.players) {
      if (!p.queue.length && this.ticks - p.heard > SILENT) p.last = still(p.last);
      const b = p.bit, i = p.queue.shift() ?? repeat(p.last);
      p.slack = Math.min(p.slack, p.queue.length);
      // After a hiccup the inputs arrive in a lump and would stay late for ever: skip the ones that are never needed.
      if (this.ticks % TICK_RATE === 0) { if (p.slack > SPARE_INPUTS) p.queue.splice(0, p.slack - SPARE_INPUTS); p.slack = p.queue.length; }
      p.last = i; p.ack = p.seq - p.queue.length;
      b.mx = clamp(i[0], -100, 100) / 100; b.my = clamp(i[1], -100, 100) / 100; b.a = b.ride && b.ride.driver === b ? b.ride.a : i[2] / 100; b.firing = (i[3] & PRESS.fire) !== 0;
      if (i[3] & PRESS.first) this.sim.ability(b, 0);
      if (i[3] & PRESS.second) this.sim.ability(b, 1);
      if (i[3] & PRESS.swap) this.sim.swap(b);
      if (i[3] & PRESS.reload) this.sim.reload(b);
    }
    this.sim.step(1 / TICK_RATE);
    if (++this.ticks % TICKS_PER_SNAPSHOT === 0) this.broadcast();
  }

  private broadcast() {
    const now = Date.now();
    for (const p of this.players) {
      const away = p.awaySince !== null && now - p.awaySince > RESUME_SECONDS * 1000, idle = p.endedAt !== null && (this.mode === 'king' ? now - p.endedAt > SPECTATE_SECONDS * 1000 : this.over !== null && now - this.over > OVER_SECONDS * 1000);
      if (away) this.drop(p);
      else if (idle) { p.ws?.close(4002); this.drop(p); }
    }
    const withTop = this.ticks % (TICK_RATE / 2) === 0;
    let lens: Lens | undefined, present: Set<number> | undefined;
    for (const p of this.players) {
      // A connection that cannot keep up skips snapshots instead of piling them up.
      if (p.ws?.readyState !== 1 || p.ws.bufferedAmount > MAX_BACKLOG) continue;
      lens ??= new Lens(this.sim);
      const watched = this.watchedBy(p), writer = p.writer ??= new SnapshotWriter();
      p.ws.send(writer.write(lens.snapshot(p.bit, watched ?? p.bit, this.ticks, p.ack, p.known, withTop, watched)));
      // A long visit can see many replacements. Keep names even off screen and between lives, until the bit leaves the match.
      if (p.known.size > 2 * this.size) {
        present ??= new Set(this.sim.bits.map((b) => b.id));
        for (const id of p.known) if (!present.has(id)) p.known.delete(id);
      }
    }
    // Even when every connection has stalled, effects belong only to this update.
    if (!lens) this.sim.fx = [];
  }

  /** The server is stopping, this room has failed or nobody is left. Nobody loses what they were carrying, and whoever is connected is told. */
  close() {
    for (const p of this.players) {
      const tokens = Math.floor(p.bit.tokens);
      if (!p.bit.gone) { this.end(p, 'uploaded', tokens, 0, undefined, true); if (this.mode === 'king') this.telemetry?.life(p.bit, 'stopped', tokens + gearWorth(p.bit), tokens); else this.telemetry?.round(p.bit, tokens + gearWorth(p.bit)); this.telemetry?.flow('upload', tokens, false); p.bit.tokens -= tokens; }
      p.ws?.close(1012);
    }
    this.players.clear(); this.sim.empty();
  }
  /** Everybody starts over, so nothing of what there is here is saved. */
  abandon() {
    for (const p of this.players) { if (!p.bit.gone && this.mode === 'king') this.telemetry?.life(p.bit, 'stopped', 0); this.send(p, { t: 'error', code: 'kicked' }); p.ws?.close(4000); this.part(p); }
    this.players.clear(); this.sim.empty();
  }
}

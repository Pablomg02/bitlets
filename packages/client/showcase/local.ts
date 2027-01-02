import { TICK_RATE, bonusOf, canStartWith, wearable, type ClientMessage, type SpawnOptions } from '@bitlets/shared';
import { Room, type Player, type RoomHost } from '../../server/src/match/room.ts';

const ROOM_SIZE = 40;
type Join = Extract<ClientMessage, { t: 'join' }>;

/** Nobody has an account here, so there is nowhere to save anything. The end says what an account would get. */
const host: RoomHost = { finish: (p, ending, tokens) => { const bonus = ending === 'uploaded' ? bonusOf(p.bit.life, tokens) : 0; const { refund } = p.bit.life; return { saved: false, balance: null, ...(refund ? { refund } : {}), ...(bonus ? { bonus } : {}) }; } };

/** Stands in for the connection to the server: a room of its own at the other end, in this same page. */
export class LocalSocket {
  static readonly OPEN = 1;
  readyState = 0;
  binaryType = 'arraybuffer';
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  private room = new Room('DEMO', false, '', ROOM_SIZE, Math.floor(Math.random() * 2 ** 31), host, null);
  private player: Player | null = null;
  private chosen: Join | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private last = performance.now();
  private debt = 0;
  /** The end that the room holds. Messages arrive a moment later, as they would from a server, and none after closing. */
  private far = {
    readyState: 1, bufferedAmount: 0, close: () => this.close(),
    send: (data: string | Uint8Array) => { const copy = typeof data === 'string' ? data : data.slice().buffer; queueMicrotask(() => { if (this.readyState === 1) this.onmessage?.({ data: copy }); }); },
  } as unknown as NonNullable<Player['ws']>;

  constructor() { setTimeout(() => { if (this.readyState !== 0) return; this.readyState = 1; this.timer = setInterval(() => this.advance(), 1000 / TICK_RATE); this.onopen?.(); }, 0); }

  send(text: string) {
    const m = JSON.parse(text) as ClientMessage;
    if (m.t === 'join') { this.chosen = m; this.player = this.room.join(this.far, { account: null, session: null, address: '', collection: new Set(['pistol:stock', 'knife:stock']) }, this.spawn(m)); }
    else if (!this.player || !this.chosen) return;
    else if (m.t === 'again') this.room.again(this.player, this.spawn(this.chosen));
    else this.room.receive(this.player, m);
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3; clearInterval(this.timer); queueMicrotask(() => this.onclose?.());
  }

  private spawn(m: Join): SpawnOptions {
    return { name: m.name || 'Guest', look: wearable(m.look), weapon: { id: canStartWith(m.weapon) ? m.weapon : 'pistol', skin: 'stock' }, abilities: m.abilities, tokens: 0 };
  }
  /** Fixed steps whatever the timer does. A hidden tab wakes up once a second: with less than a second to catch up, the client would get ahead of the room. */
  private advance() {
    const now = performance.now(), step = 1000 / TICK_RATE;
    this.debt = Math.min(this.debt + now - this.last, step * TICK_RATE); this.last = now;
    for (; this.debt >= step && this.readyState === 1; this.debt -= step) this.room.tick();
  }
}

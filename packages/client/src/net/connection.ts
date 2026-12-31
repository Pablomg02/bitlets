import { COMING_BACK, PROTOCOL, RESUME_SECONDS, SnapshotReader, type ClientMessage, type ServerMessage } from '@bitlets/shared';

export type JoinOptions = Omit<Extract<ClientMessage, { t: 'join' }>, 't' | 'v' | 'resume'>;
export type Status = 'connecting' | 'playing' | 'reconnecting' | 'closed';
type Refusal = Extract<ServerMessage, { t: 'error' }>['code'];
export interface ConnectionEvents {
  message(m: ServerMessage): void;
  /** `closed` is final. When the server gave a reason, `error` says which. */
  status(s: Status, error?: Refusal | 'offline'): void;
}

/** All in milliseconds. How often it looks at how long the server has been silent. */
const LOOK = 250;
/** Snapshots come 20 times a second. After this long without any there is a cut, and nothing else is sent: it would arrive all together, too late. */
const SILENT = 1500;
/** If it goes on for this long, that connection is given up and another one is opened. */
const GIVE_UP = 3000;
/** How long another one can take to open before trying again. */
const OPENING = 4000;
/** Between an attempt that fails at once and the next one. */
const REST = 800;

/**
 * One match over a WebSocket. If the network drops, it goes back to the same bit while the server still keeps it. A network that fails does not always close the
 * connection: it can also go silent, for minutes.
 */
export class Connection {
  private ws: WebSocket | null = null;
  private resume: string | undefined;
  private lostAt = 0;
  private finished = false;
  /** The life has ended: there is no bit to go back to, so a cut is not worth repairing. */
  over = false;
  /** There is a cut: nothing pressed now will reach the server. */
  cut = false;
  /** The server has let this connection in. Before that, an input would be counted as one of the new match. */
  private inside = false;
  private silence = 0;
  private looked = performance.now();
  private retry: ReturnType<typeof setTimeout> | undefined;
  private watch: ReturnType<typeof setInterval>;
  private room: string | null;
  private options: JoinOptions;
  private events: ConnectionEvents;

  constructor(room: string | null, options: JoinOptions, events: ConnectionEvents) { this.room = room; this.options = options; this.events = events; events.status('connecting'); this.open(); this.watch = setInterval(() => this.look(), LOOK); }

  private open() {
    const url = new URL('/ws', location.href); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; if (this.room) url.searchParams.set('room', this.room);
    const ws = (this.ws = new WebSocket(url)), reader = new SnapshotReader(); ws.binaryType = 'arraybuffer'; this.silence = 0; let error: Refusal | undefined;
    ws.onopen = () => { if (ws === this.ws) this.write({ t: 'join', v: PROTOCOL, ...this.options, ...(this.resume ? { resume: this.resume, entry: 0, stored: undefined, storedAbility: undefined, storedArmor: undefined, supplies: undefined } : {}) }); };
    ws.onmessage = (e) => {
      // One that was given up may still have something to say.
      if (ws !== this.ws) return;
      this.silence = 0; if (this.cut && this.inside) this.back();
      if (typeof e.data !== 'string') { this.events.message(reader.read(new Uint8Array(e.data as ArrayBuffer))); return; }
      const m = JSON.parse(e.data) as ServerMessage;
      if (m.t === 'error') error = m.code;
      if (m.t === 'welcome') { this.resume = m.resume; this.room = m.room; this.inside = true; this.back(); }
      if (m.t === 'resume') this.resume = m.resume;
      if (m.t === 'end') this.over = true;
      this.events.message(m);
    };
    ws.onclose = () => { if (ws === this.ws) this.lose(REST, error); };
  }
  private back() { this.cut = false; this.lostAt = 0; this.events.status('playing'); }

  /** A hidden tab only looks once a second or less, and one that was frozen has not read yet what has arrived: a look counts for little, however late it comes. */
  private look() {
    const now = performance.now(), passed = Math.min(now - this.looked, LOOK * 2), { ws } = this; this.looked = now; if (!ws || !this.resume) return;
    this.silence += passed;
    if (this.inside) {
      if (this.silence > GIVE_UP) this.lose(0); else if (this.silence > SILENT && !this.cut && !this.over) this.fail();
    // Once it has asked to come back it waits for the answer: two requests on the way could arrive in any order.
    } else if (ws.readyState === WebSocket.CONNECTING ? this.silence > OPENING : this.late) this.lose(0);
  }
  private get late() { return !!this.lostAt && Date.now() - this.lostAt > RESUME_SECONDS * 1000; }
  private fail() { this.cut = true; this.lostAt ||= Date.now(); this.events.status('reconnecting'); }
  /** This connection is of no use. Unless it is too late, there will be another after `wait`. */
  private lose(wait: number, error?: Refusal) {
    if (this.finished) return;
    const { ws } = this; this.ws = null; this.inside = false; ws?.close(COMING_BACK);
    if (error || this.over || !this.resume || this.late) { this.finish(); this.events.status('closed', error ?? 'offline'); return; }
    this.fail(); this.retry = setTimeout(() => this.open(), wait);
  }
  private finish() { this.finished = true; clearTimeout(this.retry); clearInterval(this.watch); }

  private write(m: ClientMessage) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  /** What is pressed during a cut is thrown away. */
  send(m: ClientMessage) { if (m.t === 'again') this.over = false; if (this.inside && !this.cut) this.write(m); }
  get alive() { return !this.finished; }
  /** Back to the menu. */
  leave() { this.finish(); this.write({ t: 'leave' }); this.ws?.close(); }
}

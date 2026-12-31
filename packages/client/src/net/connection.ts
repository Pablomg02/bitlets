import { PROTOCOL, RESUME_SECONDS, SnapshotReader, type ClientMessage, type ServerMessage } from '@bitlets/shared';

export type JoinOptions = Omit<Extract<ClientMessage, { t: 'join' }>, 't' | 'v' | 'resume'>;
export type Status = 'connecting' | 'playing' | 'reconnecting' | 'closed';
export interface ConnectionEvents {
  message(m: ServerMessage): void;
  /** `closed` is final. When the server gave a reason, `error` says which. */
  status(s: Status, error?: Extract<ServerMessage, { t: 'error' }>['code'] | 'offline'): void;
}

/** One match over a WebSocket. If the network drops, it goes back to the same bit while the server still keeps it. */
export class Connection {
  private ws: WebSocket | null = null;
  private resume: string | undefined;
  private lostAt = 0;
  private finished = false;
  /** The life has ended: there is no bit to go back to, so a cut is not worth repairing. */
  over = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private room: string | null;
  private options: JoinOptions;
  private events: ConnectionEvents;

  constructor(room: string | null, options: JoinOptions, events: ConnectionEvents) { this.room = room; this.options = options; this.events = events; events.status('connecting'); this.open(); }

  private open() {
    const url = new URL('/ws', location.href); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; if (this.room) url.searchParams.set('room', this.room);
    const ws = (this.ws = new WebSocket(url)), reader = new SnapshotReader(); ws.binaryType = 'arraybuffer'; let error: Extract<ServerMessage, { t: 'error' }>['code'] | undefined;
    ws.onopen = () => this.send({ t: 'join', v: PROTOCOL, ...this.options, ...(this.resume ? { resume: this.resume, entry: 0, stored: undefined, storedAbility: undefined, storedArmor: undefined, supplies: undefined } : {}) });
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') { this.events.message(reader.read(new Uint8Array(e.data as ArrayBuffer))); return; }
      const m = JSON.parse(e.data) as ServerMessage;
      if (m.t === 'error') error = m.code;
      if (m.t === 'welcome') { this.resume = m.resume; this.room = m.room; this.lostAt = 0; this.events.status('playing'); }
      if (m.t === 'resume') { this.resume = m.resume; return; }
      if (m.t === 'end') this.over = true;
      this.events.message(m);
    };
    ws.onclose = () => {
      if (this.finished || ws !== this.ws) return;
      this.lostAt ||= Date.now();
      if (error || this.over || !this.resume || Date.now() - this.lostAt > RESUME_SECONDS * 1000) { this.finished = true; this.events.status('closed', error ?? 'offline'); return; }
      this.events.status('reconnecting'); this.retry = setTimeout(() => this.open(), 800);
    };
  }

  send(m: ClientMessage) { if (m.t === 'again') this.over = false; if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  get alive() { return !this.finished; }
  /** Back to the menu. */
  leave() { this.finished = true; clearTimeout(this.retry); this.send({ t: 'leave' }); this.ws?.close(); }
}

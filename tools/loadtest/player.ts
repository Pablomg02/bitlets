import { WebSocket } from 'ws';
import { ABILITY_IDS, PRESS, PROTOCOL, Rng, SHELVES, SnapshotReader, TICK_RATE, getWorld, costOf, type ClientMessage, type InputTick, type ServerMessage, type Snapshot } from '@bitlets/shared';
import { Gaps } from './gaps.ts';

/** What all the players have seen since `recording` was turned on. */
export interface Tally { recording: boolean; snapshots: number; received: number; sent: number; gaps: Gaps; errors: Map<string, number> }
export const newTally = (): Tally => ({ recording: false, snapshots: 0, received: 0, sent: 0, gaps: new Gaps(), errors: new Map() });

const TICKS_PER_MESSAGE = 2, JOIN_SECONDS = 10, REACH = 420;
type Point = { x: number; y: number };
const nearest = <T extends Point>(from: Point, list: readonly T[]) => list.reduce<T | null>((a, b) => (a && Math.hypot(a.x - from.x, a.y - from.y) < Math.hypot(b.x - from.x, b.y - from.y) ? a : b), null);

/** A guest that plays badly but plausibly: it wanders, shoots what is close, buys what it can afford and comes back when deleted. */
export class FakePlayer {
  playing = false;
  private ws: WebSocket;
  private tally: Tally;
  private rng: Rng;
  private id = -1;
  private reader = new SnapshotReader();
  private view: Snapshot | null = null;
  private lastSnapshot = 0;
  private started = 0; private ticks = 0;
  private heading = 0; private checked = { x: 0, y: 0 };
  private leaving = false; private failed = false;
  private timer: NodeJS.Timeout | undefined;
  private deadline: NodeJS.Timeout;

  constructor(url: string, number: number, tally: Tally) {
    this.tally = tally; this.rng = new Rng(number); this.heading = this.rng.range(-Math.PI, Math.PI);
    this.ws = new WebSocket(url, { perMessageDeflate: false });
    this.deadline = setTimeout(() => { this.fail('no welcome'); this.ws.terminate(); }, JOIN_SECONDS * 1000);
    const first = this.rng.pick(ABILITY_IDS), second = this.rng.pick(ABILITY_IDS.filter((a) => a !== first));
    this.ws.on('open', () => this.send({ t: 'join', v: PROTOCOL, name: `Load-${number}`, look: { shape: 'pill', color: number % 9, eyes: 'dots', hat: 'none' }, weapon: this.rng.chance(0.8) ? 'pistol' : 'knife', abilities: [first, second], entry: 0 }));
    this.ws.on('message', (data, binary) => this.receive(data as Buffer, binary));
    this.ws.on('error', (e) => this.fail((e as NodeJS.ErrnoException).code ?? e.message));
    this.ws.on('close', (code) => { clearTimeout(this.deadline); clearInterval(this.timer); this.playing = false; this.fail(`closed with ${code}`); });
  }

  /** Stop counting snapshots and playing, keeping the socket open until the server has finished measuring. */
  stop() { if (this.playing) this.countGap(performance.now()); this.leaving = true; clearTimeout(this.deadline); clearInterval(this.timer); }
  /** Back to the menu, so the server does not keep the bit waiting. */
  leave() { if (!this.leaving) this.stop(); this.send({ t: 'leave' }); this.ws.close(); }

  /** Counted once per player: a refusal is also a closed connection. */
  private fail(why: string) { if (this.failed || this.leaving) return; this.failed = true; this.tally.errors.set(why, (this.tally.errors.get(why) ?? 0) + 1); }
  private send(m: ClientMessage) {
    if (this.ws.readyState !== WebSocket.OPEN || (this.leaving && m.t !== 'leave')) return;
    const text = JSON.stringify(m); if (this.tally.recording) this.tally.sent += text.length;
    this.ws.send(text);
  }
  private countGap(now: number) { if (this.tally.recording && this.lastSnapshot) this.tally.gaps.add(now - this.lastSnapshot); this.lastSnapshot = now; }

  private receive(data: Buffer, binary: boolean) {
    if (this.leaving) return;
    if (this.tally.recording) this.tally.received += data.length;
    const m = binary ? this.reader.read(data) : (JSON.parse(String(data)) as ServerMessage);
    if (m.t === 'welcome') { clearTimeout(this.deadline); this.playing = true; this.id = m.id; this.started = performance.now(); this.timer = setInterval(() => this.play(), (1000 / TICK_RATE) * TICKS_PER_MESSAGE); }
    else if (m.t === 's') { this.countGap(performance.now()); if (this.tally.recording) this.tally.snapshots++; this.view = m; }
    else if (m.t === 'error') this.fail(`refused: ${m.code}`);
    else if (m.t === 'end') setTimeout(() => this.send({ t: 'again', entry: 0 }), 2000);
  }

  /** Sends the ticks that are due. Timers drift, so what counts is how many ticks have gone by since joining. */
  private play() {
    const due = Math.floor(((performance.now() - this.started) * TICK_RATE) / 1000);
    // After a stall the lost time is skipped: the server would throw those inputs away.
    if (due - this.ticks > TICK_RATE / 6) this.ticks = due - TICKS_PER_MESSAGE;
    for (; this.ticks + TICKS_PER_MESSAGE <= due; this.ticks += TICKS_PER_MESSAGE) {
      const me = this.view?.me; if (!me) continue;
      const now: InputTick = this.decide(this.view!, me), next: InputTick = [now[0], now[1], now[2], now[3] & PRESS.fire];
      this.send({ t: 'in', s: this.ticks + TICKS_PER_MESSAGE, q: [now, next] });
    }
  }

  private decide(view: Snapshot, me: NonNullable<Snapshot['me']>): InputTick {
    const { rng } = this, second = this.ticks % TICK_RATE < TICKS_PER_MESSAGE;
    if (second) this.think(view, me);
    const reach = me.weapon === 'knife' ? 80 : REACH, distance = (x: number, y: number) => Math.hypot(x - me.x, y - me.y);
    let target: [number, number] | null = null, best = reach;
    for (const [id, x, y] of view.bits) { const d = distance(x, y); if (id !== this.id && d < best) { best = d; target = [x, y]; } }
    for (const [, , x, y] of view.bugs) { const d = distance(x, y); if (d < best) { best = d; target = [x, y]; } }
    const aim = target ? Math.atan2(target[1] - me.y, target[0] - me.x) + rng.range(-0.1, 0.1) : this.heading;
    let press = target ? PRESS.fire : 0; if (second && rng.chance(0.15)) press |= rng.chance(0.5) ? PRESS.first : PRESS.second;
    const speed = me.upload ? 0 : 100;
    return [Math.round(Math.cos(this.heading) * speed), Math.round(Math.sin(this.heading) * speed), Math.round(aim * 100), press];
  }

  /** Once a second: where to go, and whether to press one of the other keys. */
  private think(view: Snapshot, me: NonNullable<Snapshot['me']>) {
    const { rng } = this, stuck = Math.hypot(me.x - this.checked.x, me.y - this.checked.y) < 60;
    this.checked = { x: me.x, y: me.y };
    const token = nearest(me, view.loot.filter((l) => l[1] === 0).map((l) => ({ x: l[2], y: l[3] }))), to = me.tokens >= costOf('patch', 'machine')! && rng.chance(0.5) ? nearest(me, getWorld().machines) : token;
    if (stuck || rng.chance(0.1)) this.heading = rng.range(-Math.PI, Math.PI);
    else if (to) this.heading = Math.atan2(to.y - me.y, to.x - me.x);
    if (me.use?.k === 'machine') this.shop(me);
    else if (me.use && me.use.k !== 'pact' && rng.chance(me.use.k === 'dismount' ? 0.1 : 0.4)) this.send({ t: 'use' });
    if (me.hp < 60 && me.patches.length) this.send({ t: 'patch', i: 0 });
    if (me.tokens > 300 && !me.upload && rng.chance(0.1)) this.send({ t: 'upload' });
  }
  private shop(me: NonNullable<Snapshot['me']>) {
    if (me.use?.k !== 'machine') return;
    const items = Object.values(SHELVES).flat().filter((i) => (costOf(i, 'machine') ?? Infinity) <= me.tokens);
    if (items.length) this.send({ t: 'buy', item: this.rng.pick(items) });
    this.heading = this.rng.range(-Math.PI, Math.PI);
  }
}

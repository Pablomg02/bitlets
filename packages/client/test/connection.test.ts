import { after, before, describe, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESS, RESUME_SECONDS, TICK_RATE, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../../server/src/config.ts';
import { startServer, type RunningServer } from '../../server/src/server.ts';
import type { Player } from '../../server/src/match/room.ts';
import { Connection, type Status } from '../src/net/connection.ts';
import { Match, type Controls } from '../src/net/match.ts';

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), dir = mkdtempSync(join(tmpdir(), 'bitlets-cuts-'));
let server: RunningServer;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', MAX_ROOMS: '40' }, dir)); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

/** A network that can go silent without closing anything. What was sent meanwhile arrives all together when it comes back, as with TCP. */
class Network {
  private silent = false; private held: (() => void)[] = []; private proxy: Server; private sockets = new Set<Socket>();
  constructor() {
    this.proxy = createServer((near) => {
      const far = connect(server.port, 'localhost');
      for (const [from, to] of [[near, far], [far, near]] as const) { this.sockets.add(from); from.on('error', () => {}); from.on('data', (d) => this.pass(() => to.write(d))); from.on('close', () => this.pass(() => to.destroy())); from.on('end', () => this.pass(() => to.end())); }
    });
  }
  private pass(what: () => void) { if (this.silent) this.held.push(what); else what(); }
  async open() { await new Promise<void>((ok) => this.proxy.listen(0, 'localhost', ok)); return `http://localhost:${(this.proxy.address() as AddressInfo).port}/`; }
  cut() { this.silent = true; }
  heal() { this.silent = false; for (const f of this.held.splice(0)) f(); }
  /** Every connection breaks, and what was on the way is lost. */
  reset() { this.held = []; for (const s of this.sockets) s.destroy(); this.sockets.clear(); }
  close() { this.proxy.close(); for (const s of this.sockets) s.destroy(); }
}
/** The tests run at the same time, and each one has its own address. */
const place = new AsyncLocalStorage<string>(); Object.defineProperty(globalThis, 'location', { get: () => ({ href: place.getStore()!, protocol: 'http:' }) });
const STILL: Controls = { mx: 0, my: 0, a: 0, fire: false, press: 0 };

/** What the page does: a match, a connection and the keys, sixty times a second. */
async function play(t: TestContext) {
  const net = new Network(), href = await net.open(), said: string[] = [], log: Exclude<ServerMessage, { t: 's' }>[] = [], page = { keys: { ...STILL } as Controls, match: null as Match | null }, code = server.rooms.open(true, href)!.code;
  const connection = place.run(href, () => new Connection(code, { name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', skin: 'stock', abilities: ['dash', 'blink'], entry: 0 }, {
    message: (m) => { if (m.t !== 's') log.push(m); if (m.t === 'welcome') page.match = new Match(m.id, true); if (m.t === 's') page.match?.receive(m, performance.now() / 1000); },
    status: (s: Status, e) => { said.push(e ? `${s} ${e}` : s); },
  }));
  const beat = setInterval(() => { const m = page.match?.tick(page.keys); page.keys.press = 0; if (m) connection.send(m); }, 1000 / TICK_RATE);
  t.after(() => { clearInterval(beat); connection.leave(); net.close(); });
  const until = async (test: () => unknown, what: string) => { for (const end = Date.now() + 8000; !test(); await sleep(10)) if (Date.now() > end) throw new Error(`Never ${what}: ${said.join(', ')}`); };
  await until(() => page.match?.me, 'started');
  const id = page.match!.id, room = server.rooms.rooms.get(code)!, [player] = [...room.players] as [Player];
  room.sim.bugs = []; room.sim.loot = []; room.sim.bits = room.sim.bits.filter((b) => !b.bot); Object.assign(player.bit, { x: 2820, y: 5060, shield: 999 });
  return { net, connection, said, log, page, until, id, room, player, bit: player.bit };
}

describe('a connection that goes silent without closing', { concurrency: true }, () => {
  for (const seconds of [3, 9, 15]) test(`a silent cut of ${seconds} seconds ends in the same bit`, async (t) => {
    const p = await play(t), { bit } = p; p.page.keys = { ...STILL, mx: 1, a: 0 }; await sleep(300);
    p.net.cut(); await sleep(400); const from = bit.x; p.page.keys.press = PRESS.first; await sleep(seconds * 1000 - 400);
    assert.equal(p.said.at(-1), 'reconnecting', 'it says so'); const x = bit.x; p.net.heal(); p.page.keys = { ...STILL };
    await p.until(() => p.said.at(-1) === 'playing', 'came back'); await sleep(800);
    assert.deepEqual([p.page.match!.id, p.player.bit === bit, p.room.players.has(p.player), bit.gone], [p.id, true, true, false]);
    assert.ok(Math.abs(bit.x - x) < 5, `what was pressed is thrown away, but it moved ${bit.x - x}`); assert.equal(bit.cooldowns[0], 0, 'the dash too');
    assert.ok(x - from < 260, `it does not walk alone for the whole cut: ${x - from}`);
    p.page.keys = { ...STILL, mx: -1 }; await p.until(() => bit.x < x - 40, 'obeyed again');
    assert.ok(!p.said.some((s) => s.startsWith('closed')), p.said.join(', '));
  });

  test('a life that ends during the cut is told when coming back', async (t) => {
    const p = await play(t); await sleep(200); p.net.cut(); await sleep(300); p.bit.shield = 0; p.room.sim.hurt(p.bit, 9999, p.room.sim.spawn({ name: 'Foe' })); await sleep(4000); p.net.heal();
    await p.until(() => p.log.some((m) => m.t === 'end'), 'heard the end'); const end = p.log.find((m) => m.t === 'end')!; assert.deepEqual([end.t === 'end' && end.by?.bit, p.player.bit.gone, p.connection.alive], ['Foe', true, true]);
    p.connection.send({ t: 'again', entry: 0 }); await p.until(() => p.page.match!.me, 'started again'); assert.equal(p.player.bit.gone, false); assert.ok(!p.said.some((s) => s.startsWith('closed')));
  });

  test('a cut that lasts longer than the bit waits ends by telling what happened, and not in another life', async (t) => {
    const p = await play(t); await sleep(200); p.net.cut(); p.player.ws!.terminate(); await p.until(() => p.player.awaySince, 'noticed'); await p.until(() => p.connection.cut, 'noticed here'); assert.ok(p.connection.waits > RESUME_SECONDS - 5 && p.connection.waits <= RESUME_SECONDS);
    p.player.awaySince! -= RESUME_SECONDS * 1000; await p.until(() => !p.room.players.has(p.player), 'went'); assert.equal(p.connection.alive, true, 'it keeps trying'); p.net.heal(); p.net.reset();
    await p.until(() => p.log.some((m) => m.t === 'end'), 'heard the end'); const end = p.log.find((m) => m.t === 'end')!; assert.deepEqual([end.t === 'end' && end.away, p.log.filter((m) => m.t === 'welcome').length, p.room.players.size], [1, 1, 0]);
  });
  test('leaving during a cut does not delete the bit later', async (t) => {
    const p = await play(t); await sleep(200); p.net.cut(); await p.until(() => p.connection.cut, 'noticed'); p.connection.leave(); p.net.heal(); await p.until(() => p.player.awaySince, 'closed'); await sleep(200); assert.deepEqual([p.bit.gone, p.room.players.has(p.player)], [false, true]);
  });

  test('two cuts in a row, with the answer lost in the second one', async (t) => {
    const p = await play(t); await sleep(200); p.net.cut(); await sleep(3500);
    // The server lets it in, but the answer stays on the way, and so does everything until the browser drops that connection too.
    const { resume } = p.player; p.net.heal(); for (let i = 0; i < 2000 && p.player.resume === resume; i++) await sleep(1); assert.notEqual(p.player.resume, resume); p.net.reset();
    const id = p.page.match!.id, times = p.log.length; await p.until(() => p.log.length > times && p.said.at(-1) === 'playing', 'came back'); await sleep(200);
    assert.equal(p.page.match!.id, id); assert.equal(p.player.bit, p.bit); assert.ok(p.player.ws); assert.equal(p.room.players.size, new Set([...p.room.players].map((q) => q.bit.id)).size);
  });
});

test('a hidden tab, which looks at the clock once a second, does not take that for a cut', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'] }); let now = 0; t.mock.method(performance, 'now', () => now);
  class Fake { static OPEN = 1; static CONNECTING = 0; static all: Fake[] = []; readyState = 1; sent: string[] = []; onopen = () => {}; onmessage = (_: { data: string }) => {}; onclose = () => {}; constructor() { Fake.all.push(this); } send(m: string) { this.sent.push(m); } close() { this.readyState = 3; } }
  const real = globalThis.WebSocket; globalThis.WebSocket = Fake as never; t.after(() => { globalThis.WebSocket = real; }); const said: string[] = [];
  const c = place.run('http://localhost/', () => new Connection(null, {} as never, { message: () => {}, status: (s) => { said.push(s); } })), hear = (m: object) => Fake.all.at(-1)!.onmessage({ data: JSON.stringify(m) });
  // The browser delivers the messages, but holds the timers back.
  const wait = (ms: number, silent = false) => { for (let i = 0; i < ms; i += 50) { now += 50; if (!silent) hear({ t: 'pong', n: 0 }); if (now % 1000 === 0) t.mock.timers.tick(250); } };
  hear({ t: 'welcome', resume: 'x', room: 'r' }); wait(30_000); assert.deepEqual(said, ['connecting', 'playing']);
  // Frozen for a minute: what arrived meanwhile is read after the first look.
  now += 60_000; t.mock.timers.tick(250); wait(2000); assert.deepEqual(said, ['connecting', 'playing']); assert.equal(Fake.all.length, 1);
  c.send({ t: 'use' }); assert.equal(Fake.all[0]!.sent.length, 1);
  wait(4000, true); assert.equal(said.at(-1), 'reconnecting', 'a real one is still noticed'); c.send({ t: 'use' }); assert.equal(Fake.all[0]!.sent.length, 1, 'and nothing else is sent'); c.leave();
});

test('without a network it counts down, tries less often once the bit has gone, and gives up in the end', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'] }); let now = 0, up = true; t.mock.method(performance, 'now', () => now);
  class Fake { static OPEN = 1; static CONNECTING = 0; static all: Fake[] = []; readyState = 1; sent: string[] = []; onopen = () => {}; onmessage = (_: { data: string }) => {}; onclose = () => {}; constructor() { Fake.all.push(this); if (!up) setTimeout(() => this.onclose(), 10); } send(m: string) { this.sent.push(m); } close() { this.readyState = 3; } }
  const real = globalThis.WebSocket; globalThis.WebSocket = Fake as never; t.after(() => { globalThis.WebSocket = real; }); const said: string[] = [], c = place.run('http://localhost/', () => new Connection(null, {} as never, { message: () => {}, status: (s) => { said.push(s); } }));
  const wait = (seconds: number) => place.run('http://localhost/', () => { for (let i = 0; i < seconds * 20; i++) { now += 50; t.mock.timers.tick(50); } });
  Fake.all[0]!.onmessage({ data: JSON.stringify({ t: 'welcome', resume: 'x', room: 'r' }) }); assert.equal(c.waits, RESUME_SECONDS); up = false; Fake.all[0]!.onclose(); wait(25); assert.ok(c.cut); assert.ok(Math.abs(c.waits - (RESUME_SECONDS - 25)) <= 1, `${c.waits}`);
  const before = Fake.all.length; assert.ok(before > 20); wait(40); assert.equal(c.waits, 0); const then = Fake.all.length; wait(30); assert.ok(Fake.all.length - then < 10, `${Fake.all.length - then} tries`); assert.ok(c.alive);
  place.run('http://localhost/', () => c.hurry()); assert.equal(Fake.all.at(-1)!.readyState, 1); wait(300); assert.equal(said.at(-1), 'closed'); assert.ok(!c.alive);
});

test('a cut in the waiting room of an elimination goes back to waiting, however the connection is lost', async (t) => {
  const net = new Network(), href = await net.open(), code = server.rooms.invite(href, 'easy', 'elimination')!, lobby = server.rooms.lobbies.private.get(code)!, said: string[] = [], heard: string[] = [];
  const c = place.run(href, () => new Connection(code, { name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', skin: 'stock', abilities: ['dash', 'blink'], entry: 0 }, { message: (m) => { heard.push(m.t); }, status: (s, e) => { said.push(e ? `${s} ${e}` : s); } }));
  t.after(() => { c.leave(); net.close(); }); const until = async (test: () => unknown, what: string) => { for (const end = Date.now() + 20_000; !test(); await sleep(10)) if (Date.now() > end) throw new Error(`Never ${what}: ${said.join()} ${heard.join()}`); };
  await until(() => lobby.waiting.length === 1 && heard.includes('lobby'), 'waited'); net.reset(); await until(() => !lobby.waiting.length, 'left'); await until(() => lobby.waiting.length === 1, 'waited again');
  const before = lobby.waiting[0]; net.cut(); await sleep(12_600); net.heal(); await until(() => lobby.waiting.length === 1 && lobby.waiting[0] !== before, 'noticed the silence'); await until(() => heard.at(-1) === 'lobby', 'heard it');
  assert.deepEqual(said, ['connecting']); c.start(); await until(() => heard.includes('welcome'), 'started'); assert.equal(said.at(-1), 'playing');
});

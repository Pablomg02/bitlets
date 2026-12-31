import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { FLAG, PEACE, PROTOCOL, RESUME_SECONDS, SnapshotReader, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { networkOf } from '../src/http.ts';
import type { Player } from '../src/match/room.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-'));
let server: RunningServer, base: string;
const passwords = new QuickPasswords();
const boot = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, join(import.meta.dirname, 'site')), { passwords }); base = `http://localhost:${server.port}`; };
before(boot);
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const api = async (method: string, path: string, body?: object, cookie = '', headers: Record<string, string> = {}) => {
  const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie, ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', raw: r.headers.get('set-cookie') ?? '' };
};
type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

class Client {
  ws: WebSocket; reader = new SnapshotReader(); log: ServerMessage[] = []; closed: Promise<number>; private waiting: (() => void)[] = [];
  constructor(cookie = '', query = '', headers: Record<string, string> = {}) {
    this.ws = new WebSocket(`ws://localhost:${server.port}/ws${query}`, { headers: { cookie, ...headers } });
    this.ws.on('message', (d, binary) => { this.log.push(binary ? this.reader.read(d as Buffer) : JSON.parse(String(d))); for (const w of this.waiting.splice(0)) w(); });
    this.closed = new Promise((ok) => { this.ws.on('close', ok); this.ws.on('error', () => ok(-1)); });
  }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)); }
  async wait<T extends ServerMessage['t']>(t: T, test: (m: Of<T>) => boolean = () => true): Promise<Of<T>> {
    for (let i = 0, stop = Date.now() + 5000; ; ) {
      for (; i < this.log.length; i++) { const m = this.log[i]!; if (m.t === t && test(m as Of<T>)) return m as Of<T>; }
      if (Date.now() > stop) throw new Error(`No "${t}" message arrived`);
      await Promise.race([new Promise<void>((ok) => this.waiting.push(ok)), new Promise((ok) => setTimeout(ok, 200))]);
    }
  }
  async join(o: Partial<Extract<ClientMessage, { t: 'join' }>> = {}) {
    await new Promise((ok) => this.ws.once('open', ok));
    this.send({ t: 'join', v: PROTOCOL, name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...o });
    return this.wait('welcome');
  }
}
/** Ids are only unique inside a room. */
const playerOf = (w: Of<'welcome'>) => { const room = server.rooms.rooms.get(w.room)!; for (const p of room.players) if (p.bit.id === w.id) return { room, p }; throw new Error('Not in a room'); };
/** Moves a player somewhere quiet and removes the bugs, so nothing interferes. */
const calm = (w: Of<'welcome'>) => { const { room, p } = playerOf(w); room.sim.bugs = []; room.sim.loot = []; room.sim.bits = room.sim.bits.filter((b) => !b.bot); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60 }); return { room, p, bit: p.bit }; };
let n = 0; const signUp = async (extra: object = {}) => { const name = `user_${++n}`, r = await api('POST', '/api/signup', { name, password: 'correct horse', ...extra }); return { name, ...r }; };

test('accounts: sign up, sign in, recover and delete', async () => {
  const a = await signUp();
  assert.equal(a.status, 200); assert.equal(a.body.profile.tokens, 0); assert.deepEqual(a.body.profile.collection.sort(), ['knife:stock', 'pistol:stock']);
  assert.match(a.raw, /HttpOnly; SameSite=Lax/); assert.match(a.body.recovery, /^(\w{5}-){3}\w{5}$/);
  assert.equal((await api('GET', '/api/me', undefined, a.cookie)).body.name, a.name);
  assert.equal((await api('GET', '/api/me')).body, null);
  assert.equal((await api('POST', '/api/signup', { name: a.name.toUpperCase(), password: 'another one' })).body.error, 'name_taken');
  assert.equal((await api('POST', '/api/login', { name: a.name, password: 'nope nope' })).status, 401);
  assert.equal((await api('POST', '/api/login', { name: 'nobody_here', password: 'nope nope' })).status, 401);
  const r = await api('POST', '/api/recover', { name: a.name, code: a.body.recovery.toLowerCase(), password: 'brand new one' });
  assert.equal(r.status, 200);
  assert.equal((await api('GET', '/api/me', undefined, a.cookie)).body, null, 'old sessions are closed');
  assert.equal((await api('DELETE', '/api/me', { password: 'correct horse' }, r.cookie)).status, 401);
  assert.equal((await api('DELETE', '/api/me', { password: 'brand new one' }, r.cookie)).status, 200);
  assert.equal((await api('POST', '/api/login', { name: a.name, password: 'brand new one' })).status, 401);
});

test('requests from other sites are refused', async () => {
  assert.equal((await api('POST', '/api/login', { name: 'x', password: 'y' }, '', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await api('POST', '/api/login', { name: 'x', password: 'y' }, '', { origin: 'https://evil.example', 'x-forwarded-host': 'evil.example' })).status, 403, 'only a trusted proxy can say where it comes from');
  const c = new Client('', '', { origin: 'https://evil.example' });
  assert.equal(await c.closed, -1);
});

test('only files of the client are served', async () => {
  const get = (path: string) => new Promise<number>((ok) => request({ port: server.port, path }, (r) => { r.resume(); ok(r.statusCode!); }).end());
  assert.equal(await get('/../server.test.ts'), 404); assert.equal(await get('/%2e%2e/server.test.ts'), 404); assert.equal(await get('/%ZZ'), 400);
});

test('a guest plays: the server moves the bit and confirms the inputs', async () => {
  const c = new Client(), w = await c.join(); assert.equal(w.guest, true);
  const { bit } = calm(w), x = bit.x;
  for (let s = 6; s <= 60; s += 6) { c.send({ t: 'in', s, q: Array.from({ length: 6 }, () => [100, 0, 0, 0] as [number, number, number, 0]) }); await new Promise((ok) => setTimeout(ok, 90)); }
  const snap = await c.wait('s', (m) => m.ack >= 50);
  assert.ok(snap.me!.x > x + 100, `moved ${snap.me!.x - x}`);
  assert.ok(c.log.some((m) => m.t === 's' && m.info?.some((i) => i.id === w.id && i.name === 'Tester')));
  c.ws.close();
});

test('abilities travel inside the inputs and are pressed once', async () => {
  const c = new Client(), w = await c.join(), { bit } = calm(w), x = bit.x;
  c.send({ t: 'in', s: 1, q: [[100, 0, 0, 2]] });
  await c.wait('s', (m) => !!m.me && m.me.x > x + 150 && m.me.cooldowns[0] > 2);
  c.ws.close();
});

test('the sign of peace reaches whoever is close, and goes with the first shot', async () => {
  const c = new Client(), w = await c.join(), other = new Client(), { p } = playerOf(await other.join()), { bit } = calm(w); Object.assign(p.bit, { x: bit.x + 200, y: bit.y });
  const flagged = (m: Of<'s'>) => !!((m.bits.find((r) => r[0] === w.id)?.[7] ?? 0) & FLAG.peace);
  c.send({ t: 'peace' }); await other.wait('s', flagged); const seen = other.log.length;
  c.send({ t: 'in', s: 1, q: [[0, 0, 0, 1]] }); await other.wait('s', (m) => other.log.indexOf(m) > seen && !flagged(m) && m.bits.some((r) => r[0] === w.id)); assert.ok(bit.sign.wait > PEACE.wait - PEACE.up, 'and not because its time was up'); c.ws.close(); other.ws.close();
});

test('sending inputs faster than time passes does not make anyone faster', async () => {
  const c = new Client(), w = await c.join(), { bit } = calm(w), x = bit.x, t = Date.now();
  for (let k = 1; k <= 60; k++) { c.send({ t: 'in', s: k * 10, q: Array.from({ length: 10 }, () => [100, 0, 0, 0] as [number, number, number, 0]) }); await new Promise((ok) => setTimeout(ok, 15)); }
  const speed = (bit.x - x) / ((Date.now() - t) / 1000);
  assert.ok(speed < 230, `went at ${speed}`);
  c.ws.close();
});

test('tokens brought in are taken from the account, and uploading brings them back with the haul', async () => {
  const a = await signUp(), id = server.accounts.session(a.cookie.split('=')[1]!)!.account;
  const poor = new Client(a.cookie), pw = await poor.join({ entry: 250 });
  assert.equal(playerOf(pw).p.bit.tokens, 0, 'cannot bring what it does not have');
  poor.send({ t: 'leave' }); await poor.closed;
  server.accounts.record(id, { life: { seconds: 0, kills: 0, brought: 0, metres: 0, pacts: 0, sold: 0, gear: 0, packed: 0, bugs: {}, weapons: {}, held: new Set() }, ending: 'uploaded', tokens: 600 });
  const c = new Client(a.cookie), w = await c.join({ entry: 500 }), { bit } = calm(w);
  assert.equal(bit.tokens, 500); assert.equal(server.accounts.profile(id)!.tokens, 100);
  bit.tokens = 540; bit.weapon = { id: 'raygun', skin: 'mint' }; bit.life.held.add('raygun:mint'); bit.life.bugs.daemon = 3;
  c.send({ t: 'upload' }); await c.wait('s', (m) => !!m.me?.upload); bit.upload!.done = bit.upload!.total;
  const end = await c.wait('end');
  assert.equal(end.how, 'uploaded'); assert.deepEqual(end.weapon, { id: 'raygun', skin: 'mint', sold: 0 }); assert.equal(end.balance, 100 + 540);
  const me = (await api('GET', '/api/me', undefined, a.cookie)).body;
  assert.ok(me.collection.includes('raygun:mint')); assert.equal(me.totals.bug_daemon, 3); assert.equal(me.totals.best_upload, 600);
  c.ws.close();
});

test('a guest who uploads can keep the haul by signing up, once', async () => {
  const c = new Client(), w = await c.join(), { bit } = calm(w);
  bit.tokens = 77; c.send({ t: 'upload' }); await c.wait('s', (m) => !!m.me?.upload); bit.upload!.done = bit.upload!.total;
  const end = await c.wait('end'); assert.equal(end.saved, false); assert.ok(end.claim);
  assert.equal((await signUp({ claim: end.claim })).body.profile.tokens, 77);
  assert.equal((await signUp({ claim: end.claim })).body.profile.tokens, 0);
  c.ws.close();
});

test('a dropped connection keeps the bit, and leaving loses what it carried', async () => {
  const c = new Client(), w = await c.join(), { p, bit } = calm(w); bit.tokens = 40;
  c.ws.terminate(); await c.closed; await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(p.ws, null); assert.equal(bit.gone, false);
  const back = new Client(), w2 = await back.join({ resume: w.resume }); assert.equal(w2.id, w.id);
  assert.equal((await back.wait('s')).me!.tokens, 40);
  back.send({ t: 'leave' }); await back.closed; assert.equal(bit.gone, true);
});

test('a silent connection gives its bit up only to whoever has the token, and what it had on the way does not count', async () => {
  const input = (s: number, x: number): ClientMessage => ({ t: 'in', s, q: [[x, 0, 0, 0], [x, 0, 0, 0]] }), old = new Client(), w = await old.join(), { p, bit } = calm(w);
  const other = new Client(), o = await other.join({ resume: `${w.resume.slice(0, -1)}${w.resume.endsWith('A') ? 'B' : 'A'}` }); assert.notEqual(o.id, w.id); assert.equal(old.ws.readyState, WebSocket.OPEN); other.ws.close();
  const back = new Client(), b = await back.join({ resume: w.resume }); assert.equal(b.id, w.id); assert.notEqual(b.resume, w.resume); assert.equal((await old.wait('error')).code, 'elsewhere');
  const x = bit.x; for (let s = 2; s < 40; s += 2) old.ws.send(JSON.stringify(input(s, 100))); old.ws.send('{"t":"leave"}'); await old.closed; assert.deepEqual([bit.x, bit.gone, p.seq], [x, false, 0]);
  // The answer may have got lost: until the page speaks with the new token, the one it came with is still good.
  back.ws.terminate(); await back.closed; const third = new Client(), c = await third.join({ resume: w.resume }); assert.equal(c.id, w.id);
  third.send(input(2, 0)); while (!p.seq) await new Promise((ok) => setTimeout(ok, 5));
  for (const used of [w.resume, b.resume]) { const late = new Client(); assert.notEqual((await late.join({ resume: used })).id, w.id, 'and then it is not'); late.ws.close(); }
  assert.equal(third.ws.readyState, WebSocket.OPEN); third.ws.close();
});

test('without inputs for a second the bit stands still, and the lump that comes afterwards is thrown away', async () => {
  const c = new Client(), w = await c.join(), { p, bit } = calm(w), walk = (s: number, x = 100) => c.send({ t: 'in', s, q: [[x, 0, 0, 0], [x, 0, 0, 0]] }), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  walk(2); await wait(1300); const x = bit.x; assert.ok(x > 2850); await wait(200); assert.ok(Math.abs(bit.x - x) < 1);
  for (let s = 4; s <= 80; s += 2) walk(s); c.send({ t: 'upload' }); await wait(150); assert.deepEqual([Math.abs(bit.x - x) < 1, p.ack, !!bit.upload], [true, 80, false]);
  await wait(200); walk(82, -100); await wait(150); assert.ok(bit.x < x, 'what comes next counts'); c.ws.close();
});

test('a connection that goes silent is given up, and one that only answers keeps its place', async (t) => {
  const other = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'silent'), ROOM_SIZE: '12', MAX_PER_ADDRESS: '4' }, dir), { passwords, lookEvery: 60 }), sockets: WebSocket[] = []; t.after(async () => { for (const ws of sockets) ws.terminate(); await other.close(); });
  const until = async (test: () => boolean) => { for (const stop = Date.now() + 5000; !test(); await new Promise((ok) => setTimeout(ok, 5))) assert.ok(Date.now() < stop, 'too long'); };
  const open = async (autoPong = true) => { const ws = new WebSocket(`ws://localhost:${other.port}/ws`, { autoPong }); sockets.push(ws); await new Promise((ok) => ws.once('open', ok)); return ws; };
  const enter = async (autoPong?: boolean) => {
    const ws = await open(autoPong), before = new Set([...other.rooms.rooms.values()].flatMap((r) => [...r.players])); let p: Player | undefined;
    ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 }));
    await until(() => !!(p = [...other.rooms.rooms.values()].flatMap((r) => [...r.players]).find((x) => !before.has(x)))); return { ws, p: p! };
  };
  // A paused socket reads nothing, so it does not answer, and it does not close either.
  const hidden = await enter(), dead = await enter(), busy = await enter(false), stranger = await open(), line = hidden.p.ws, [room] = other.rooms.rooms.values(); let answers = 0; line!.on('pong', () => answers++);
  // What a player says is enough, even if the answers are late behind everything else.
  const talk = setInterval(() => busy.ws.send('{"t":"ping","n":1}'), 20); t.after(() => clearInterval(talk));
  room!.sim.bugs = []; room!.sim.bits = room!.sim.bits.filter((b) => !b.bot); dead.ws.pause(); stranger.pause();
  await until(() => !dead.p.ws); assert.equal(dead.ws.readyState, WebSocket.OPEN, 'it does not know'); assert.deepEqual([dead.p.bit.gone, room!.players.size], [false, 3], 'it has some time to come back');
  dead.p.awaySince! -= RESUME_SECONDS * 1000; await until(() => dead.p.bit.gone); assert.equal(room!.players.size, 2);
  answers = 0; await until(() => answers > 6); assert.deepEqual([hidden.p.ws === line, hidden.p.bit.gone, hidden.p.seq, !!busy.p.ws], [true, false, 0, true]);
  // Only four fit from here, so the places of the other two are free, also that of the one that never joined.
  await enter(); await enter();
});

test('playing from a second tab takes over the same bit', async () => {
  const a = await signUp(), one = new Client(a.cookie), w = await one.join(), two = new Client(a.cookie);
  assert.equal((await two.join()).id, w.id); assert.equal((await one.wait('error')).code, 'elsewhere');
  const { room, p } = calm(w); room.sim.forfeit(p.bit); await two.wait('end');
  const three = new Client(a.cookie); await three.join(); await three.wait('s', (m) => !!m.me); assert.equal(p.bit.gone, false, 'opening the game during the final screen starts again'); three.ws.close();
});

test('private rooms are reached by code and save nothing', async () => {
  const { code } = (await api('POST', '/api/rooms', {})).body, a = await signUp(), c = new Client(a.cookie, `?room=${code}`), w = await c.join();
  assert.equal(w.private, true); assert.equal(w.room, code);
  const { bit } = calm(w); bit.tokens = 300; c.send({ t: 'upload' }); await c.wait('s', (m) => !!m.me?.upload); bit.upload!.done = bit.upload!.total;
  assert.equal((await c.wait('end')).saved, false);
  assert.equal((await api('GET', '/api/me', undefined, a.cookie)).body.tokens, 0);
  const lost = new Client('', '?room=NOPE99'); await new Promise((ok) => lost.ws.once('open', ok)); lost.send({ t: 'join', v: PROTOCOL } as ClientMessage);
  assert.equal((await lost.wait('error')).code, 'no_room'); c.ws.close();
});

test('broken messages do not break the room', async () => {
  const c = new Client(), w = await c.join();
  for (const bad of ['{', 'null', '[]', '{"t":"in","s":1,"q":[[1,2]]}', '{"t":"in","s":2,"q":[[null,1,1,1]]}', '{"t":"buy","item":"__proto__"}', '{"t":"buy","item":"toString"}', '{"t":"order","item":"toString"}', '{"t":"order","item":7}', '{"t":"order"}', '{"t":"patch","i":-1}', '{"t":"in","s":3,"q":[[1e9,-1e9,1e300,1e9]]}', '{"t":"what"}']) c.ws.send(bad);
  const last = c.log.length; await new Promise((ok) => setTimeout(ok, 200));
  assert.ok(c.log.slice(last).some((m) => m.t === 's')); assert.ok(Number.isFinite(playerOf(w).p.bit.x)); c.ws.close();
});

test('binary messages are ignored, and a flood of them closes only that connection', async () => {
  const good = new Client(), w = await good.join(), { bit } = calm(w), c = new Client(); await c.join();
  for (let i = 0; i < 40; i++) c.ws.send(randomBytes(1 + i * 100)); c.ws.send(new Uint8Array(0));
  await new Promise((ok) => setTimeout(ok, 150)); assert.equal(c.ws.readyState, WebSocket.OPEN, 'a few do nothing');
  for (let i = 0; i < 400; i++) c.ws.send(randomBytes(20));
  assert.equal((await c.wait('error')).code, 'kicked'); assert.equal(await c.closed, 4000);
  const x = bit.x, last = good.log.length; good.send({ t: 'in', s: 6, q: Array.from({ length: 6 }, () => [100, 0, 0, 0] as [number, number, number, number]) });
  await new Promise((ok) => setTimeout(ok, 200)); assert.ok(bit.x > x && good.log.length > last, 'the others keep playing'); good.ws.close();
});

test('a client from before is told to reload, in a way it understands', async () => {
  const c = new Client(); await new Promise((ok) => c.ws.once('open', ok));
  const text = new Promise<string>((ok) => c.ws.once('message', (d, binary) => ok(binary ? 'binary' : String(d)))); c.send({ t: 'join', v: PROTOCOL - 1, name: 'Old' } as ClientMessage);
  assert.deepEqual(JSON.parse(await text), { t: 'error', code: 'version' }); assert.equal(await c.closed, 4000);
});

test('after skipping snapshots on a slow connection, the next one is right', async () => {
  const c = new Client(), w = await c.join(), { room, p, bit } = calm(w), other = room.sim.spawn({ name: 'other' }); Object.assign(other, { x: 2900, y: 5060, shield: 60 });
  const token = (id: number, x: number) => ({ id, x, y: 5160, toX: x, toY: 5160, age: 1, group: 0, kind: 'ability' as const, ability: 'dash' as const }); room.sim.loot = [token(90001, 2700), token(90002, 2720)];
  await c.wait('s', (m) => m.loot.length === 2 && m.bits.some((b) => b[0] === other.id));
  Object.defineProperty(p.ws!, 'bufferedAmount', { value: 1e6, configurable: true }); await new Promise((ok) => setTimeout(ok, 120)); const before = c.log.length;
  room.sim.loot = [token(90002, 2720), token(90003, 2740)]; Object.assign(other, { x: 3000, tokens: 77 }); bit.tokens = 55; await new Promise((ok) => setTimeout(ok, 200));
  assert.equal(c.log.length, before, 'nothing is sent meanwhile'); delete (p.ws as { bufferedAmount?: number }).bufferedAmount;
  const s = await c.wait('s', (m) => m.me?.tokens === 55); assert.deepEqual(s.loot.map((l) => l[0]).sort(), [90002, 90003]);
  const o = s.bits.find((b) => b[0] === other.id)!; assert.equal(o[1], Math.round(other.x)); assert.equal(o[8], 77); assert.equal(s.me!.x, Math.round(bit.x * 100) / 100); c.ws.close();
});

test('consumables are thrown where the message says, as far as they go, and anything else is ignored', async () => {
  const c = new Client(), w = await c.join(), { bit, sim } = { ...calm(w), sim: playerOf(w).room.sim }, lands = async (message: object) => { bit.patches = ['frost']; sim.frosts = []; c.send({ t: 'patch', i: 0, ...message } as never); for (let i = 0; i < 50 && bit.patches.length; i++) await new Promise((ok) => setTimeout(ok, 10)); const e = await c.wait('s', (m) => m.fx.some((f) => f.k === 'frost')); c.log.length = 0; const f = e.fx.find((q) => q.k === 'frost')!; return f.k === 'frost' ? [f.x2 - f.x, f.y2 - f.y] : []; };
  // In the open: it starts anywhere on the coast, and a wall would stop the grenade.
  Object.assign(bit, { x: 2600, y: 5160 });
  assert.deepEqual((await lands({ x: bit.x + 40, y: bit.y })).map((v) => Math.round(v / 10)), [4, 0]);
  for (const bad of [{ x: 1e308, y: -1e308 }, { x: 'a', y: null }, {}]) { const at = await lands(bad); assert.ok(at.every(Number.isFinite) && Math.hypot(at[0]!, at[1]!) <= 330, JSON.stringify(at)); }
  c.ws.close();
});

test('no message can bring the server down', async () => {
  const c = new Client(); await c.join(); c.ws.send('{"t":"ping","n":{"toString":1,"valueOf":1}}');
  const a = await signUp(), d = new Client(a.cookie); await new Promise((ok) => d.ws.once('open', ok));
  d.ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: {}, look: 7, weapon: {}, abilities: 3, entry: [] })); await d.wait('welcome'); await d.wait('s', (m) => m.me?.weapon === 'pistol');
  for (const name of ['\u0000', '\ud800', {}, 5]) assert.equal((await api('POST', '/api/login', { name, password: 'whatever else' })).status, 401);
  // A frame that breaks the WebSocket protocol, right after being refused for having too many connections.
  const small = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'small'), MAX_PER_ADDRESS: '1' }, dir)), first = new WebSocket(`ws://localhost:${small.port}/ws`); await new Promise((ok) => first.once('open', ok));
  const raw = connect(small.port, 'localhost'); raw.on('error', () => {});
  raw.write('GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n'); await new Promise((ok) => raw.once('data', ok));
  raw.write(Buffer.from([255, 255, 255, 255])); await new Promise((ok) => setTimeout(ok, 100));
  assert.equal((await fetch(`http://localhost:${small.port}/healthz`)).status, 200); first.close(); raw.destroy(); await small.close(); c.ws.close(); d.ws.close();
});

test('whoever creates a match chooses how good its bots are', async () => {
  const other = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'levels'), TRUST_PROXY: '1', ROOM_SIZE: '10' }, dir), { passwords });
  const levels = async (ip: string, body: object) => {
    const r = await fetch(`http://localhost:${other.port}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) }), { code } = (await r.json()) as { code: string };
    return [...new Set(other.rooms.rooms.get(code)!.sim.bits.map((b) => b.brain!.level))].sort();
  };
  assert.deepEqual(await levels('1.1.1.1', { bots: 'hard' }), ['hard']);
  // Anything else is what public matches have.
  for (const [i, body] of [{}, { bots: 'constructor' }, { bots: { toString: 1 } }].entries()) assert.deepEqual(await levels(`2.2.2.${i}`, body), ['easy', 'hard', 'normal']);
  await other.close();
});

test('one address cannot fill the server, lock others out or multiply over IPv6', async () => {
  const other = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'other'), TRUST_PROXY: '1', MAX_ROOMS: '4' }, dir), { passwords });
  const from = async (ip: string, path: string, body: object) => (await fetch(`http://localhost:${other.port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) })).status;
  assert.deepEqual([await from('1.1.1.1', '/api/rooms', {}), await from('1.1.1.1', '/api/rooms', {}), await from('1.1.1.1', '/api/rooms', {})], [200, 200, 503]);
  assert.deepEqual([await from('2.2.2.2', '/api/rooms', {}), await from('3.3.3.3', '/api/rooms', {})], [200, 503], 'one is kept for public matches');
  for (let i = 0; i < 6; i++) assert.equal(await from('4.4.4.4', '/api/signup', { name: 'x', password: 'correct horse' }), 400);
  assert.equal(await from('4.4.4.4', '/api/signup', { name: 'owner', password: 'correct horse' }), 200, 'mistakes do not use up the sign-ups');
  for (let i = 0; i < 12; i++) await from('5.5.5.5', '/api/login', { name: 'owner', password: 'guess number' });
  assert.equal(await from('5.5.5.5', '/api/login', { name: 'owner', password: 'correct horse' }), 429); assert.equal(await from('4.4.4.4', '/api/login', { name: 'owner', password: 'correct horse' }), 200);
  await other.close();
  assert.equal(networkOf('2001:db8:1:2::1'), networkOf('2001:0db8:0001:0002:ffff:1:2:3')); assert.notEqual(networkOf('2001:db8:1:2::1'), networkOf('2001:db8:1:3::1')); assert.equal(networkOf('::ffff:10.0.0.1'), '10.0.0.1'); assert.equal(networkOf('::1'), '0:0:0:0::/64');
});

test('deleting an account never leaves someone else paying for it', async () => {
  const a = await signUp(), c = new Client(a.cookie); await new Promise((ok) => c.ws.once('open', ok));
  // The match starts while the password is being checked.
  passwords.delay = 150; const gone = api('DELETE', '/api/me', { password: 'correct horse' }, a.cookie); c.send({ t: 'join', v: PROTOCOL, name: 'late', look: {} as never, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 });
  await c.wait('welcome'); assert.equal((await gone).status, 409); passwords.delay = 0; c.send({ t: 'leave' }); await c.closed;
  const id = server.accounts.session(a.cookie.split('=')[1]!)!.account, d = new Client(a.cookie); await new Promise((ok) => d.ws.once('open', ok));
  assert.equal((await api('DELETE', '/api/me', { password: 'correct horse' }, a.cookie)).status, 200); assert.ok(server.accounts.session((await signUp()).cookie.split('=')[1]!)!.account > id, 'numbers are not reused');
  d.send({ t: 'join', v: PROTOCOL, name: 'ghost', look: {} as never, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 }); assert.equal((await d.wait('welcome')).guest, true); d.ws.close();
});

test('a haul that arrives while the connection is down is not lost', async () => {
  const c = new Client(), w = await c.join(), { bit } = calm(w); bit.tokens = 90; c.send({ t: 'upload' }); await c.wait('s', (m) => !!m.me?.upload);
  c.ws.terminate(); await c.closed; await new Promise((ok) => setTimeout(ok, 40)); bit.upload!.done = 99; await new Promise((ok) => setTimeout(ok, 60)); assert.equal(bit.gone, true);
  const back = new Client(); await back.join({ resume: w.resume }); const end = await back.wait('end'); assert.equal(end.summary.tokens, 90);
  assert.equal((await signUp({ claim: end.claim })).body.profile.tokens, 90); back.ws.close();
});

test('nothing counts after leaving', async () => {
  const a = await signUp(), id = server.accounts.session(a.cookie.split('=')[1]!)!.account; server.accounts.refund(id, 600);
  const c = new Client(a.cookie), w = await c.join(), { room } = calm(w); c.send({ t: 'leave' }); for (let i = 0; i < 5; i++) c.send({ t: 'again', entry: 500 }); await c.closed;
  assert.equal(server.accounts.profile(id)!.tokens, 600); assert.ok(![...room.players].some((p) => p.account === id));
});

test('idle compute is charged once, however often the profile is read', async () => {
  const { Accounts } = await import('../src/storage/accounts.ts'), { openDatabase } = await import('../src/storage/database.ts');
  let now = 0; const DAY = 86_400_000, browser = { device: null, session: null }, acc = new Accounts(openDatabase(':memory:'), () => now, null, passwords), r = await acc.signUp('saver', 'correct horse', {}, browser); assert.ok(typeof r === 'object');
  acc.refund(r.account, 11_000); now = 3 * DAY;
  assert.equal(acc.profile(r.account)!.idle, 199); assert.equal(acc.profile(r.account)!.idle, 0); assert.equal(acc.profile(r.account)!.tokens, 10_801);
  const v = await acc.signUp('careless', 'correct horse', {}, browser); assert.ok(typeof v === 'object'); acc.refund(v.account, 11_000); const start = now; now += 30 * DAY;
  acc.record(v.account, { life: { seconds: 1, kills: 0, brought: 0, metres: 0, pacts: 0, sold: 0, gear: 0, packed: 0, bugs: {}, weapons: {}, held: new Set() }, ending: 'left', tokens: 0 }); assert.equal(acc.profile(v.account)!.tokens, 8_472, 'playing without looking at the profile does not skip it'); now = start;
  now = 900 * DAY; assert.equal(acc.profile(r.account)!.tokens, 8_000, 'never more than 30% of what is over 1000');
  assert.ok(acc.bring(r.account, 500)); assert.equal(acc.profile(r.account)!.tokens, 7_500);
});

test('telemetry reaches the disk without names, and closing gives back what players carried', async () => {
  const a = await signUp(), c = new Client(a.cookie), w = await c.join(), { bit } = calm(w); bit.tokens = 123;
  await new Promise((ok) => setTimeout(ok, 1200));
  await server.close();
  const db = new DatabaseSync(join(dir, 'telemetry.sqlite'), { readOnly: true });
  assert.ok((db.prepare('SELECT sum(seconds) AS n FROM t_zone WHERE bot = 0').get() as { n: number }).n > 0);
  assert.ok((db.prepare("SELECT sum(tokens) AS n FROM t_life WHERE ending = 'uploaded' AND bot = 0").get() as { n: number }).n > 0);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM t_life').all()).includes(a.name)); db.close();
  await boot();
  assert.equal((await api('GET', '/api/me', undefined, a.cookie)).body.tokens, 123);
});

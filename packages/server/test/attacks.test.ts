import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { DEFAULT_LOOK, PROTOCOL, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Busy, queue } from '../src/storage/passwords.ts';
import { QuickPasswords } from './quick-passwords.ts';

/** Behind a proxy, as on the Internet: each test comes from addresses of its own. */
const dir = mkdtempSync(join(tmpdir(), 'bitlets-attacks-')), site = join(dir, 'site.html'), passwords = new QuickPasswords(), SEATS = 4;
const boot = (more: Record<string, string> = {}, now?: () => number) => startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, `data-${Object.values(more).join('-') || 'main'}`), TRUST_PROXY: '1', ROOM_SIZE: '12', MAX_PER_ADDRESS: String(SEATS), SIGNUPS_PER_HOUR: '1000', ...more }, dir), { passwords, ...(now ? { now } : {}) });
let server: RunningServer;
before(async () => { writeFileSync(site, ''); server = await boot(); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const until = async (test: () => unknown, what: string, ms = 5000) => { for (const stop = Date.now() + ms; !test(); await sleep(5)) assert.ok(Date.now() < stop, `never: ${what}`); };
async function call(from: string, method: string, path: string, body?: object, headers: Record<string, string> = {}, on = server) {
  const r = await fetch(`http://localhost:${on.port}${path}`, { method, headers: { 'x-forwarded-for': from, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }), text = await r.text();
  return { status: r.status, body: (/^[[{]|^null$/.test(text) ? JSON.parse(text) : text) as any, set: r.headers.get('set-cookie') ?? '', headers: r.headers };
}
const HTTPS = { 'x-forwarded-proto': 'https' }, PASSWORD = 'correct horse';
let n = 0; const signUp = async (name = `target_${++n}`, headers = {}) => { const r = await call('192.0.2.1', 'POST', '/api/signup', { name, password: PASSWORD }, headers); return { ...r, name, cookie: r.set.split(';')[0]! }; };
const guess = async (from: string, name: string) => (await call(from, 'POST', '/api/login', { name, password: 'guess number' })).status;

type Line = { ws: WebSocket; log: ServerMessage[]; send(m: object): void };
async function open(from: string, query = '', headers: Record<string, string> = {}): Promise<Line> {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${query}`, { headers: { 'x-forwarded-for': from, ...headers } }), log: ServerMessage[] = [];
  ws.on('error', () => {}); ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => { ws.once('open', ok); ws.once('close', ok); });
  return { ws, log, send: (m) => ws.send(JSON.stringify(m)) };
}
const hello = (o: object = {}) => ({ t: 'join', v: PROTOCOL, name: 'Tester', look: DEFAULT_LOOK, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...o });
/** What the server says to whoever wants to come in: `welcome`, or why not. */
async function enter(from: string, o: object = {}, query = '', headers: Record<string, string> = {}) {
  const line = await open(from, query, headers); if (line.ws.readyState === 1) line.send(hello(o)); const said = () => line.log.find((m) => m.t === 'welcome' || m.t === 'error'); await until(said, 'an answer');
  const m = said()!; return { ...line, said: m.t === 'error' ? m.code : m.t, room: m.t === 'welcome' ? m.room : '' };
}
const HANDSHAKE = 'Host: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n';
/** A program that opens a connection and never closes its half. */
const rude = (text: string) => { const s = connect({ port: server.port, allowHalfOpen: true }); let gone = false; s.on('error', () => {}); s.on('close', () => { gone = true; }); s.resume(); s.write(text);
  // An empty ping now and then, to find out whether the server still has it.
  const t = setInterval(() => { if (gone) clearInterval(t); else s.write(Buffer.from([0x89, 0x80, 0, 0, 0, 0])); }, 100); return { s, get gone() { return gone; } }; };

/* ---------- Limits ---------- */
test('one person with a whole IPv6 block does not count as thousands', async () => {
  const { name } = await signUp(); let n = 0;
  for (let i = 0; i < 60; i++) if ((await guess(`2001:db8:1:${i.toString(16)}::1`, name)) === 401) n++; assert.equal(n, 40, 'a /56 has four times what one address has');
  for (let i = 0; i < 200; i++) if ((await guess(`2001:db8:1:${(256 * (1 + (i % 100)) + i).toString(16)}::1`, name)) === 401) n++; assert.equal(n, 160, 'and a /48, sixteen');
  assert.equal(await guess('2001:db8:2::1', name), 401, 'the block next to it has its own');
});

test('one that insists does not use up what its neighbours have', async () => {
  const { name } = await signUp(); for (let i = 0; i < 60; i++) await guess('2001:db8:3:1::1', name); let n = 0;
  for (let i = 0; i < 10; i++) if ((await guess('2001:db8:3:2::1', name)) === 401) n++; assert.equal(n, 10);
});

test('the port that some proxies add is not another address', async () => {
  for (const [i, at] of [(p: number) => `198.51.100.1:${p}`, (p: number) => `[2001:db8:4::1]:${p}`].entries()) { const { name } = await signUp(); let n = 0; for (let p = 0; p < 15; p++) if ((await guess(at(4000 + p), name)) === 401) n++; assert.equal(n, 10, `${i}`); }
});

test('private rooms and connections are limited for the whole block too', async () => {
  const other = await boot({ MAX_ROOMS: '16' }); let rooms = 0; for (let i = 0; i < 12; i++) if ((await call(`2001:db8:5:${(i * 256).toString(16)}::1`, 'POST', '/api/rooms', {}, {}, other)).status === 200) rooms++; await other.close(); assert.equal(rooms, 4);
  const lines: Line[] = []; for (let i = 0; i < SEATS * 5; i++) lines.push(await open(`2001:db8:6:${i.toString(16)}::1`)); await sleep(50); assert.equal(lines.filter((l) => !l.log.length).length, SEATS * 4); for (const l of lines) l.ws.terminate();
});

test('whoever has asked for least goes first, and whoever has asked for most is the one left out', async () => {
  const turn = queue(1, 3), done: string[] = [], jobs: Promise<unknown>[] = [], ask = (who: string, used: number) => { jobs.push(turn(async () => { await sleep(5); done.push(who); }, used).catch((e) => { assert.ok(e instanceof Busy); done.push(`not ${who}`); })); };
  ask('first', 1); ask('greedy', 0.9); ask('greedier', 1); ask('some', 0.5); ask('new', 0); ask('also new', 0); await Promise.all(jobs); assert.deepEqual(done, ['not greedier', 'not greedy', 'first', 'new', 'also new', 'some']);
});

test('a flood of passwords does not keep a player from signing in', async () => {
  const { name } = await signUp(); passwords.delay = 100; try {
    // More than fit, and time for all of them to be there.
    const flood = Array.from({ length: 56 }, (_, i) => guess(`203.0.113.${i % 14}`, 'nobody')); await sleep(300);
    const r = await call('192.0.2.7', 'POST', '/api/login', { name, password: PASSWORD }); assert.equal(r.status, 200); const left = await Promise.race([Promise.all(flood).then(() => 'none'), sleep(0)]); assert.notEqual(left, 'none', 'the flood is still waiting'); await Promise.all(flood);
  } finally { passwords.delay = 0; }
});

test('nobody can keep the server busy by asking for a profile', async () => {
  const { cookie } = await signUp(), answers: number[] = []; for (let i = 0; i < 70; i++) answers.push(...(await Promise.all(Array.from({ length: 10 }, () => call('192.0.2.8', 'GET', '/api/me', undefined, { cookie })))).map((r) => r.status));
  assert.deepEqual([answers.slice(0, 500).every((s) => s === 200), answers.at(-1)], [true, 429]); assert.equal((await call('192.0.2.9', 'GET', '/api/me', undefined, { cookie })).status, 200);
});

test('coming and going all the time is stopped, and so is looking for rooms by trying codes', async () => {
  const { code } = (await call('192.0.2.10', 'POST', '/api/rooms', {})).body; let n = 0;
  for (let i = 0; i < SEATS * 5 + 5; i++) { const c = await enter('192.0.2.11', {}, i % 2 ? '?room=AAAAAA' : ''); if (c.said !== 'full') n++; if (c.said === 'welcome') c.send({ t: 'leave' }); await until(() => c.ws.readyState === 3, 'closed'); } assert.equal(n, SEATS * 5);
  assert.equal((await enter('192.0.2.11', {}, `?room=${code}`)).said, 'full', 'not even the right one'); const friend = await enter('192.0.2.12', {}, `?room=${code}`); assert.equal(friend.said, 'welcome'); friend.ws.terminate();
});

/* ---------- Names ---------- */
test('nobody takes a name that passes for the one of somebody else, nor plays with it', async () => {
  await signUp('Elvio'); await signUp('Ángel');
  for (const name of ['Еlvio', 'EIvio', 'E1vio', 'ELVI0', 'ＥＬＶＩＯ', 'ángel', 'ÁNGEL']) { const r = await signUp(name); assert.ok(['name_taken', 'bad_name'].includes(r.body.error), name); }
  for (const name of ['\u3164\u3164\u3164', 'Elvio\u3164', 'Elv\u115fio', '\ufdfa\ufdfa\ufdfa']) assert.equal((await signUp(name)).body.error, 'bad_name', JSON.stringify(name));
  for (const name of ['Ильяс', '山田太郎', '한국어', 'Łukasz', 'Zoë_99', 'Angel']) assert.equal((await signUp(name)).status, 200, name);
  const g = await enter('192.0.2.13', { name: 'EIvio' }), names = [...server.rooms.rooms.get(g.room)!.players].map((p) => p.bit.name); assert.match(names.join(), /^EIvio-\d{4}$/); g.ws.terminate();
});

test('changing the name follows the same rule, and the one from before stays reserved in all its forms', async () => {
  const a = await signUp('Marina'), b = await signUp('Oliver'), rename = (cookie: string, name: string) => call('192.0.2.14', 'PUT', '/api/me/name', { name, password: PASSWORD }, { cookie });
  assert.equal((await rename(b.cookie, 'MarIna')).body.error, 'name_taken'); assert.equal((await rename(b.cookie, 'M\u0430rina')).body.error, 'bad_name'); assert.equal((await rename(a.cookie, 'Marinera')).status, 200);
  assert.equal((await signUp('Mar1na')).body.error, 'name_taken'); assert.equal((await signUp('Marlnera')).body.error, 'name_taken'); assert.equal((await signUp('Marineta')).status, 200);
});

/* ---------- Behind HTTPS ---------- */
test('behind HTTPS the cookie belongs to this host alone, and without it nothing changes', async () => {
  const a = await signUp(undefined, HTTPS); assert.match(a.set, /^__Host-bitlets_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Secure$/); const token = a.cookie.split('=')[1]!, me = async (cookie: string, headers: Record<string, string> = {}) => (await call('192.0.2.2', 'GET', '/api/me', undefined, { cookie, ...headers })).body?.name ?? null;
  assert.equal(await me(a.cookie, HTTPS), a.name); assert.equal(await me(`bitlets_session=${token}`, HTTPS), null, 'another subdomain could have put it there');
  // The proxy may forget to say it for WebSockets.
  assert.equal(await me(`bitlets_session=${'x'.repeat(43)}; ${a.cookie}`), a.name); assert.match((await call('192.0.2.2', 'POST', '/api/logout', {}, { cookie: a.cookie, ...HTTPS })).set, /^__Host-bitlets_session=; .*Max-Age=0; Secure$/);
  const plain = await signUp(); assert.match(plain.set, /^bitlets_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax$/); assert.equal(await me(plain.cookie), plain.name);
});

test('every answer says what the page may do, and only over HTTPS that it is always so', async () => {
  for (const [method, path] of [['GET', '/'], ['GET', '/api/config'], ['GET', '/legal/privacy'], ['GET', '/nothing'], ['POST', '/'], ['GET', '/healthz'], ['GET', '/%ZZ'], ['GET', '/site.html']] as const) {
    const plain = (await call('192.0.2.3', method, path)).headers, safe = (await call('192.0.2.3', method, path, undefined, HTTPS)).headers, policy = plain.get('content-security-policy')!;
    assert.match(policy, /default-src 'self'/, path); assert.doesNotMatch(policy, /unsafe|\*|ws: /, path); assert.match(policy, /connect-src 'self' ws:\/\/localhost:\d+;/); assert.match(safe.get('content-security-policy')!, /connect-src 'self' wss:\/\/localhost:\d+;/);
    assert.deepEqual([plain.get('strict-transport-security'), safe.get('strict-transport-security'), plain.get('x-content-type-options')], [null, 'max-age=31536000', 'nosniff'], path);
  }
});

test('over HTTPS, the same name without it is another site', async () => {
  const { name } = await signUp(), origin = `http://localhost:${server.port}`, body = { name, password: PASSWORD };
  assert.deepEqual([(await call('192.0.2.4', 'POST', '/api/login', body, { origin, ...HTTPS })).status, (await call('192.0.2.4', 'POST', '/api/login', body, { origin: origin.replace('http', 'https'), ...HTTPS })).status, (await call('192.0.2.4', 'POST', '/api/login', body, { origin })).status], [403, 200, 200]);
});

/* ---------- Connections ---------- */
test('a connection that is refused does not stay open for as long as the other end wants', async () => {
  const nowhere = rude(`GET /nope HTTP/1.1\r\n${HANDSHAKE}\r\n`), crowd = Array.from({ length: SEATS + 3 }, () => rude(`GET /ws HTTP/1.1\r\n${HANDSHAKE}X-Forwarded-For: 192.0.2.15\r\n\r\n`));
  await sleep(4500); const gone = crowd.filter((c) => c.gone).length; for (const c of [nowhere, ...crowd]) c.s.destroy(); assert.deepEqual([nowhere.gone, gone], [true, 3]);
});

test('what somebody does not read does not pile up', async () => {
  const c = await enter('192.0.2.16'), room = server.rooms.rooms.get(c.room)!, p = [...room.players].at(-1); Object.defineProperty(p!.ws!, 'bufferedAmount', { value: 1e6, configurable: true });
  c.send({ t: 'ping', n: 1 }); await until(() => !p!.ws, 'cut'); assert.equal(p!.bit.gone, false, 'it can still come back'); await until(() => c.ws.readyState === 3, 'closed');
});

test('a flood of pings is a flood', async () => {
  const c = await enter('192.0.2.17'); for (let i = 0; i < 30 && c.ws.readyState === 1; i++) { for (let k = 0; k < 15; k++) c.ws.ping('x'); await sleep(10); } await until(() => c.log.some((m) => m.t === 'error' && m.code === 'kicked'), 'kicked');
});

test('a made-up token does not lead to a public match of one’s choice', async () => {
  const other = await boot({ MAX_ROOMS: '6' }); await other.close(); const a = await enter('192.0.2.18'), b = server.rooms.open(false)!;
  const c = await enter('192.0.2.19', { resume: 'x' }, `?room=${b.code}`); assert.notEqual(c.room, b.code); assert.equal((await enter('192.0.2.19', {}, `?room=${b.code}`)).said, 'no_room'); for (const l of [a, c]) l.ws.terminate();
});

test('a request cut halfway leaves nothing in the log', async (t) => {
  const log = t.mock.method(console, 'error', () => {}); for (let i = 0; i < 5; i++) { const s = connect(server.port); s.on('error', () => {}); s.write('POST /api/login HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 90\r\n\r\n{"na'); await sleep(20); s.destroy(); } await sleep(100); assert.equal(log.mock.callCount(), 0);
});

test('a failure while answering costs that request and nothing else', async (t) => {
  const log = t.mock.method(console, 'error', () => {}), broken = () => { throw new Error('disk I/O error'); }; t.mock.method(server.accounts.suggestions, 'any', broken); assert.equal((await call('192.0.2.20', 'GET', '/legal/privacy')).status, 500);
  const session = t.mock.method(server.accounts, 'session', broken); assert.equal((await open('192.0.2.20')).ws.readyState, 3); session.mock.restore(); assert.equal(log.mock.callCount(), 2); assert.equal((await call('192.0.2.20', 'GET', '/healthz')).status, 200);
});

/* ---------- What others wrote ---------- */
test('dependencies only come from the npm registry, and each one with its hash', () => {
  const { packages } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../package-lock.json'), 'utf8')) as { packages: Record<string, { resolved?: string; integrity?: string; link?: boolean }> };
  const strange = Object.entries(packages).filter(([path, p]) => path.includes('node_modules/') && !p.link && !(p.resolved?.startsWith('https://registry.npmjs.org/') && p.integrity?.startsWith('sha512-'))); assert.deepEqual(strange, []);
});

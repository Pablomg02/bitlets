import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { DAILY, PROTOCOL, UPDATE_SECONDS, VERSION, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

/* Before another version comes in, whoever is playing has a while, nobody starts a life and nobody loses anything. Each test has a server of its own. */
const dir = mkdtempSync(join(tmpdir(), 'bitlets-updating-')); let server: RunningServer, base = '', n = 0;
after(() => rmSync(dir, { recursive: true }));
const boot = async (t: { after(f: () => Promise<void>): void }) => { const s = (server = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, String(++n)), ROOM_SIZE: '12', MAX_PER_ADDRESS: '50' }, dir), { passwords: new QuickPasswords() })); base = `http://localhost:${s.port}`; t.after(() => s.close()); };
const until = async <T>(get: () => T | null | undefined | false, what: string): Promise<T> => { for (const stop = Date.now() + 5000; ; await new Promise((ok) => setTimeout(ok, 5))) { const v = get(); if (v) return v; assert.ok(Date.now() < stop, what); } };
const post = async (path: string, body: object, cookie = '') => { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };
const get = async (path: string, cookie = '') => (await (await fetch(base + path, { headers: { cookie } })).json()) as any;
const signUp = async () => (await post('/api/signup', { name: `mover_${++n}`, password: 'correct horse' })).cookie;
async function play(cookie = '', o: object = {}) {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie } }), log: ServerMessage[] = []; ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok)); const closed = new Promise<number>((ok) => ws.on('close', ok)), send = (m: object) => ws.send(JSON.stringify(m));
  send({ t: 'join', v: PROTOCOL, name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...o } as ClientMessage);
  const hear = <T extends ServerMessage['t']>(t: T) => until(() => log.find((m): m is Extract<ServerMessage, { t: T }> => m.t === t), `no ${t}`); return { ws, log, closed, hear, send };
}
/** Somebody alive, in peace and with something to lose. */
async function busy(cookie = '') {
  const c = await play(cookie), w = await c.hear('welcome'), room = server.rooms.rooms.get(w.room)!, player = [...room.players].find((p) => p.bit.id === w.id)!; room.sim.bugs = []; room.sim.bits = room.sim.bits.filter((b) => !b.bot); Object.assign(player.bit, { x: 2820, y: 5060, shield: 999, tokens: 120 }); return { ...c, w, room, player };
}

test('everybody hears how long is left, and nobody else gets in', async (t) => {
  await boot(t); const cookie = await signUp(), a = await busy(cookie), code = (await post('/api/rooms', {})).body.code as string; assert.deepEqual([(await get('/healthz')).updatesIn, (await get('/api/config')).version], [null, VERSION]);
  server.rooms.warn(); assert.equal((await a.hear('updating')).seconds, UPDATE_SECONDS); const { updatesIn } = await get('/healthz'); assert.ok(updatesIn > UPDATE_SECONDS - 5 && updatesIn <= UPDATE_SECONDS);
  const b = await play(); assert.equal((await b.hear('error')).code, 'updating'); await b.closed; assert.ok(!b.log.some((m) => m.t === 'welcome'));
  const r = await post('/api/rooms', {}); assert.deepEqual([r.status, r.body.error], [503, 'updating']); assert.ok(server.rooms.rooms.has(code)); assert.equal(server.rooms.open(false), null);
  server.rooms.warn(1); assert.ok(server.rooms.updatesIn! > UPDATE_SECONDS - 5, 'asking twice does not change when'); assert.ok(!a.player.bit.gone); assert.equal(a.log.filter((m) => m.t === 'updating').length, 1);
});

test('whoever loses the connection goes back to their bit and hears it too', async (t) => {
  await boot(t); const cookie = await signUp(), a = await busy(cookie); server.rooms.warn(); await a.hear('updating'); a.ws.close(1001); await until(() => a.player.awaySince !== null, 'still there');
  const b = await play(cookie, { resume: '' }); assert.deepEqual([(await b.hear('welcome')).back, (await b.hear('updating')).seconds > 0, a.player.bit.tokens], [1, true, 120]);
});

test('nobody starts another life, and what they uploaded is still theirs', async (t) => {
  await boot(t); const cookie = await signUp(), a = await busy(cookie), other = await busy(await signUp()); server.rooms.warn(); a.room.sim.toggleUpload(a.player.bit); await until(() => a.player.bit.upload, 'not uploading'); a.player.bit.upload!.done = 99; const end = await a.hear('end'); assert.deepEqual([end.how, end.cut, end.balance], ['uploaded', undefined, 120 + DAILY]);
  a.send({ t: 'again', entry: 100 }); assert.equal((await a.hear('error')).code, 'updating'); await a.closed; assert.equal((await get('/api/me', cookie)).tokens, 120 + DAILY, 'nor does it take what they wanted to bring');
  assert.ok(!other.player.bit.gone, 'the others go on');
});

test('when the time is up the matches end, with what everybody carried at home and the server still there', async (t) => {
  await boot(t); const cookie = await signUp(), a = await busy(cookie), g = await busy(), away = await signUp(), c = await busy(away); c.ws.close(1001); await until(() => c.player.awaySince !== null, 'still there');
  server.rooms.warn(0.3); for (const who of [a, g]) { const end = await who.hear('end'); assert.deepEqual([end.how, end.cut, end.summary.tokens], ['uploaded', 1, 120]); await who.closed; }
  assert.deepEqual([(await get('/api/me', cookie)).tokens, (await get('/api/me', away)).tokens, (await g.hear('end')).claim], [120 + DAILY, 120 + DAILY, g.w.resume]); const health = await get('/healthz'); assert.deepEqual([health.updatesIn, health.players], [0, 0]);
  assert.equal((await (await play()).hear('error')).code, 'updating', 'until somebody stops it');
});

test('it does not wait for anybody who is not playing', async (t) => {
  await boot(t); server.rooms.warn(); assert.equal(server.rooms.updatesIn, 0, 'nobody is there');
  await boot(t); const a = await busy(await signUp()); server.rooms.warn(); a.send({ t: 'leave' }); await until(() => server.rooms.updatesIn === 0, 'still waiting');
  await boot(t); const b = await busy(await signUp()); server.rooms.warn(); b.player.bit.shield = 0; b.room.sim.forfeit(b.player.bit); await until(() => server.rooms.updatesIn === 0, 'waits for a final screen'); assert.equal((await b.hear('end')).how, 'deleted');
});

test('if nobody stops the server, people play again', async (t) => {
  await boot(t); const said = t.mock.method(console, 'warn', () => {}); t.mock.timers.enable({ apis: ['setTimeout'] }); server.rooms.warn(); assert.ok(server.rooms.updating); t.mock.timers.tick(61_000); t.mock.timers.reset(); assert.deepEqual([server.rooms.updatesIn, said.mock.callCount()], [null, 1]);
});

test('stopping the server halfway saves and ends at once', async (t) => {
  await boot(t); const cookie = await signUp(), a = await busy(cookie), { accounts } = server; server.rooms.warn(); await a.hear('updating'); const from = Date.now(); let saved = 0; const record = accounts.record.bind(accounts); accounts.record = (...x) => { const r = record(...x); saved = x[1].tokens; return r; };
  await server.close(); assert.deepEqual([(await a.hear('end')).cut, saved], [1, 120]); assert.ok(Date.now() - from < 3000);
});

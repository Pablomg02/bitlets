import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { KENNEL, PROTOCOL, THING_IDS, isPetName, petLook, type CityState, type ClientMessage, type Pet, type PetId, type PlotState, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { QuickPasswords } from './quick-passwords.ts';

/* What becomes of a bug that somebody has in a jar, however their life ends, and what can be done with it at home. Catching it is in the tests of the shared package. */
const dir = mkdtempSync(join(tmpdir(), 'bitlets-pets-')), proof = { password: 'correct horse' }, passwords = new QuickPasswords(), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0;
const start = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000', ROOMS_PER_ADDRESS: '20' }, dir), { passwords }); };
before(start); after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const call = async (method: string, path: string, body?: object, cookie = '') => { const r = await fetch(`http://127.0.0.1:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie }; };
const KNOWS = `?knows=${THING_IDS.length}`;
async function someone(...brings: PetId[]) {
  const name = `keeper_${++n}`, { cookie } = await call('POST', '/api/signup', { name, ...proof, keep: true }), id = server.accounts.find(name)!.id, pets = async () => ((await call('GET', `/api/me/plot${KNOWS}`, undefined, cookie)).body as PlotState).pets!;
  const a = { name, cookie, id, pets, ask: async (ask: unknown) => { const r = await call('POST', `/api/me/plot/pet${KNOWS}`, { ask }, cookie); return r.status === 200 ? (r.body as PlotState).pets! : (r.body.error as string); } }; await pets();
  if (brings.length) { const d = openDatabase(dir), add = d.prepare('INSERT INTO pets (account, kind, name, out, since) VALUES (?, ?, ?, ?, 0)'); brings.forEach((k, i) => add.run(id, k, 'crumb', Number(i < KENNEL.out))); d.close(); } return a;
}
type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
/** Somebody on the island with those in their jars, and nobody else around. */
async function play(caught: PetId[], o: { cookie?: string; room?: string; resume?: string } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws${o.room ? `?room=${o.room}` : ''}`, { headers: { cookie: o.cookie ?? '' } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok())); ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: ClientMessage) => ws.send(JSON.stringify(m)), wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 300; i++) { const m = log.find((q) => q.t === t); if (m) return m as Of<T>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  send({ t: 'join', v: PROTOCOL, name: 'Keeper', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...(o.resume ? { resume: o.resume } : {}) }); if (o.resume) { await Promise.race([wait('welcome'), wait('end')]); return { wait, log } as never; }
  const w = await wait('welcome'), room = server.rooms.rooms.get(w.room)!, p = [...room.players].find((q) => q.bit.id === w.id)!; room.sim.bugs = []; room.sim.loot = []; for (const b of room.sim.bits.filter((q) => q.bot)) room.sim.remove(b); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60, caught: [...caught] });
  return { ws, send, wait, closed, room, player: p, bit: p.bit, resume: w.resume, upload: async () => { send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit.upload; i++) await sleep(10); p.bit.upload!.done = p.bit.upload!.total; return wait('end'); }, leave: async () => { send({ t: 'leave' }); await closed; } };
}
const kinds = (pets: Pet[]) => pets.map((p) => p.kind);

test('uploading takes them home, where they go out with a name of their own until there are enough outside', async () => {
  const a = await someone(); assert.deepEqual(await a.pets(), []); const p = await play(['leak', 'sniffer', 'leak'], a), end = await p.upload(); assert.deepEqual([end.pets, end.homeless], [['leak', 'sniffer', 'leak'], undefined]); await p.leave();
  const pets = await a.pets(); assert.deepEqual(kinds(pets), ['leak', 'sniffer', 'leak']); assert.ok(pets.every((q) => q.out && isPetName(q.name))); assert.equal(new Set(pets.map((q) => q.name)).size, 3);
  const q = await play(['worm', 'miner'], a); await q.upload(); await q.leave(); assert.deepEqual((await a.pets()).map((o) => o.out), [true, true, true, true, false]);
});

test('whoever is deleted or leaves brings nothing home', async () => {
  const a = await someone(), p = await play(['shell'], a); p.room.sim.wiped(p.bit); const end = await p.wait('end'); assert.deepEqual([end.how, end.pets], ['deleted', undefined]); assert.ok(p.room.sim.loot.some((l) => l.kind === 'pet')); await p.leave();
  const q = await play(['shell'], a); await q.leave(); assert.deepEqual(await a.pets(), []);
});

test('a private match keeps nothing, and a guest keeps them with an account', async () => {
  const a = await someone(), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(['daemon'], { ...a, room: code }), end = await p.upload(); assert.deepEqual([end.saved, end.pets], [false, undefined]); await p.leave(); assert.deepEqual(await a.pets(), []);
  // With no tokens at all there is still something to keep.
  const g = await play(['trojan']), theirs = await g.upload(); assert.ok(theirs.claim); assert.deepEqual(theirs.pets, ['trojan']); await g.leave();
  const name = `keeper_${++n}`, { cookie, body } = await call('POST', '/api/signup', { name, ...proof, claim: theirs.claim }); assert.equal(body.claimed, true); assert.deepEqual(kinds(((await call('GET', `/api/me/plot${KNOWS}`, undefined, cookie)).body as PlotState).pets!), ['trojan']);
});

test('what happens to them when the connection is lost: still there, or said once as lost', async () => {
  const a = await someone(), p = await play(['miner'], a); p.ws.terminate(); await p.closed; for (let i = 0; i < 100 && p.player.ws; i++) await sleep(5); assert.deepEqual(p.bit.caught, ['miner'], 'the bit waits with it'); p.room.sim.wiped(p.bit);
  for (let i = 0; i < 100 && !p.bit.gone; i++) await sleep(5); const back = await play([], { ...a, resume: p.resume }) as unknown as { wait(t: 'end'): Promise<Of<'end'>> }, end = await back.wait('end'); assert.deepEqual([end.away, end.left?.pets], [1, ['miner']]); assert.deepEqual(await a.pets(), []);
});

test('if the server has to stop, whoever had one goes home with it', async () => {
  const a = await someone(), p = await play(['worm'], a), g = await play(['leak']); await server.close(); const [mine, theirs] = [await p.wait('end'), await g.wait('end')]; assert.deepEqual([mine.cut, mine.pets, theirs.cut, theirs.pets], [1, ['worm'], 1, ['leak']]); await start();
  assert.deepEqual(kinds(await a.pets()), ['worm']);
});

test('with no more room at home the rest go free, and it says how many', async () => {
  const a = await someone(...Array<PetId>(KENNEL.most - 1).fill('leak')), p = await play(['sniffer', 'worm', 'worm'], a), end = await p.upload(); assert.deepEqual([end.pets, end.homeless], [['sniffer'], 2]); await p.leave(); assert.equal((await a.pets()).length, KENNEL.most);
});

test('they get names from the list, go in and out, and can be let go', async () => {
  const a = await someone('leak', 'worm', 'shell', 'miner', 'daemon'), b = await someone('leak'), [x, , , , last] = await a.pets();
  assert.equal(await a.ask({ p: 'out', id: last!.id, out: true }), 'pets_out'); await a.ask({ p: 'out', id: x!.id, out: false }); assert.deepEqual(((await a.ask({ p: 'out', id: last!.id, out: true })) as Pet[]).map((p) => p.out), [false, true, true, true, true]);
  assert.equal(((await a.ask({ p: 'name', id: x!.id, name: 'captain' })) as Pet[])[0]!.name, 'captain');
  for (const bad of [{ p: 'name', id: x!.id, name: 'Something rude' }, { p: 'name', id: x!.id }, { p: 'out', id: x!.id, out: 1 }, { p: 'sell', id: x!.id }, { p: 'free', id: 'x' }, null, 'free']) assert.equal(await a.ask(bad), 'bad_request');
  assert.equal(await b.ask({ p: 'free', id: x!.id }), 'no_thing', 'not those of others'); assert.equal((await a.pets()).length, 5); const before = server.accounts.profile(a.id)!.tokens; assert.equal(((await a.ask({ p: 'free', id: x!.id })) as Pet[]).length, 4); assert.equal(await a.ask({ p: 'free', id: x!.id }), 'no_thing'); assert.equal(server.accounts.profile(a.id)!.tokens, before, 'and it gives nothing');
});

test('the neighbours see those that are out, at once, and nothing else about them', async () => {
  const a = await someone('leak', 'sniffer', 'worm', 'worm', 'miner'), b = await someone(), enter = async (o: { cookie: string; name: string }) => (await call('POST', '/api/me/city/enter', { as: o.name }, o.cookie)).body as CityState; await enter(a);
  const seen = async () => (await enter(b)).people.find((p) => p.name === a.name)!.plot.pets, mine = await a.pets(); assert.deepEqual(await seen(), mine.slice(0, 4).map((p) => ({ kind: p.kind, name: p.name, look: petLook(p) })));
  for (const p of mine.slice(0, 4)) await a.ask({ p: 'out', id: p.id, out: false }); assert.equal(await seen(), undefined, 'put away, nobody sees them');
});

test('they can be downloaded, starting over keeps them and deleting the account does not', async () => {
  const a = await someone('leak'), rows = () => { const d = openDatabase(dir), r = d.prepare('SELECT count(*) AS n FROM pets WHERE account = ?').get(a.id) as { n: number }; d.close(); return r.n; };
  assert.deepEqual((await call('GET', '/api/me/export', undefined, a.cookie)).body.pets.map((p: { kind: string }) => p.kind), ['leak']); assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200); assert.equal(rows(), 1); assert.equal((await call('DELETE', '/api/me', proof, a.cookie)).status, 200); assert.equal(rows(), 0);
});

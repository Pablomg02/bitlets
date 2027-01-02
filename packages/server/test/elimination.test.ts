import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { DAILY, ELIMINATION, PROTOCOL, SnapshotReader, type Bit, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { Lobbies, type Lobby, type Waiter } from '../src/match/lobbies.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

/* The second way of playing, from the waiting room to what it leaves in the account. What happens on the island is in the tests of the shared package. */
/** Seconds that it waits here for somebody else, so that a slow computer does not start one before everybody is in. How long it really waits has its own tests. */
const PATIENT = 30;
const patient = (s: RunningServer) => { s.rooms.lobbies.pace = { quiet: PATIENT, likely: PATIENT, wait: PATIENT }; return s; };
const dir = mkdtempSync(join(tmpdir(), 'bitlets-elimination-')); let server: RunningServer, n = 0;
before(async () => { server = patient(await startServer(readConfig({ PORT: '0', DATA_DIR: dir, MAX_ROOMS: '12', MAX_PER_ADDRESS: '200', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() })); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
const until = async <T>(get: () => T | null | undefined | false, what: string): Promise<T> => { for (const stop = Date.now() + 5000; ; await new Promise((ok) => setTimeout(ok, 5))) { const v = get(); if (v) return v; assert.ok(Date.now() < stop, `never: ${what}`); } };
const post = async (path: string, body: object, cookie = '') => { const r = await fetch(`http://localhost:${server.port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };
const get = async (path: string, cookie = '') => (await (await fetch(`http://localhost:${server.port}${path}`, { headers: { cookie } })).json()) as any;
const signUp = async () => { const name = `last_${++n}`, r = await post('/api/signup', { name, password: 'correct horse' }); return { name, cookie: r.cookie, id: (server.accounts as any).db.prepare('SELECT id FROM accounts WHERE name = ?').get(name).id as number }; };
const keep = (id: number, kind: string, item: string, amount = 1) => Number((server.accounts as any).db.prepare("INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (?, ?, ?, 'stock', 0, ?)").run(id, kind, item, amount).lastInsertRowid);

async function page(cookie = '', o: object = {}, query = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${query}`, { headers: { cookie } }), log: ServerMessage[] = [], reader = new SnapshotReader(); ws.on('error', () => {}); ws.on('message', (d, binary) => { log.push(binary ? reader.read(d as Buffer) : JSON.parse(String(d))); });
  const closed = new Promise<number>((ok) => ws.on('close', ok)), send = (m: ClientMessage | object) => ws.send(JSON.stringify(m)); await new Promise((ok) => ws.once('open', ok));
  send({ t: 'join', v: PROTOCOL, name: `guest${++n}`, look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, mode: 'elimination', ...o });
  const last = <T extends ServerMessage['t']>(t: T) => log.findLast((m): m is Of<T> => m.t === t), hear = <T extends ServerMessage['t']>(t: T, test: (m: Of<T>) => boolean = () => true) => until(() => { const m = last(t); return m && test(m) ? m : null; }, t);
  return { ws, log, closed, send, last, hear, heard: (code: string) => log.some((m) => m.t === 'notice' && m.code === code) };
}
type Page = Awaited<ReturnType<typeof page>>;
/** Starts it now instead of waiting, and returns what there is of each one inside. */
async function begin(pages: Page[]): Promise<{ room: any; sim: any; bits: any }> {
  server.rooms.lobbies.public.starts = 0; server.rooms.lobbies.tick(); return inside(pages);
}
async function inside(pages: Page[]): Promise<{ room: any; sim: any; bits: any }> {
  const ids = await Promise.all(pages.map(async (p) => (await p.hear('welcome')).id)), room = [...server.rooms.rooms.values()].find((r) => [...r.players].some((p) => p.bit.id === ids[0]))!, bits = ids.map((id) => room.sim.bits.find((b) => b.id === id)!);
  // Nothing happens by itself: the tests say who falls.
  room.sim.bugs = []; for (const b of room.sim.bits) { b.brain = null; b.shield = 0; } return { room, sim: room.sim, bits };
}
const bots = (sim: { bits: Bit[] }) => sim.bits.filter((b) => b.bot && !b.gone);
const out = async (pages: Page[]) => { for (const p of pages) { if (p.ws.readyState === 1) p.send({ t: 'leave' }); await p.closed; } };

test('whoever presses first waits, others come into the same one and bots take the rest', async () => {
  const a = await page(), first = await a.hear('lobby'); assert.deepEqual([first.people, first.of, first.code, first.host], [1, ELIMINATION.size, undefined, undefined]); assert.ok(first.seconds! > PATIENT - 2 && first.seconds! <= PATIENT);
  const now = await get('/api/modes'); assert.deepEqual([now.elimination.people, now.elimination.waiting, now.king.people], [1, 1, 0]); assert.ok(now.elimination.seconds > 0);
  const b = await page(); await a.hear('lobby', (m) => m.people === 2); const { room, sim, bits } = await begin([a, b]);
  assert.deepEqual([room.mode, sim.bits.length, bits[0] !== bits[1], sim.round!.of, a.last('welcome')!.mode, a.last('welcome')!.private], ['elimination', ELIMINATION.size, true, ELIMINATION.size, 'elimination', false]);
  // The door is closed: the next one waits for another.
  const c = await page(); assert.equal((await c.hear('lobby')).people, 1); await new Promise((ok) => setTimeout(ok, 50)); assert.equal(room.players.size, 2); assert.equal(room.places, 0);
  // And whoever wants the endless one does not end up here.
  const k = await page('', { mode: 'king' }); const w = await k.hear('welcome'); assert.deepEqual([w.mode, w.room !== a.last('welcome')!.room], ['king', true]); await out([a, b, c, k]); await until(() => !server.rooms.rooms.has(room.code), 'the match goes once nobody is in it'); assert.equal(server.rooms.lobbies.public.starts, null);
});

test('nothing leaves the account until it starts, and then only what fits, and no tokens', async () => {
  const u = await signUp(), ray = keep(u.id, 'weapon', 'raygun'), gun = keep(u.id, 'weapon', 'rifle'), worn = keep(u.id, 'armor', 'light', 25); server.accounts.refund(u.id, 900);
  const a = await page(u.cookie, { stored: gun, storedArmor: worn, entry: 250 }); await a.hear('lobby'); assert.equal((await get('/api/me', u.cookie)).stored.length, 2); const { bits: [me] } = await begin([a]) as { bits: [Bit] };
  const p = await get('/api/me', u.cookie); assert.deepEqual([me.weapon.id, me.armor?.id, me.tokens, p.tokens, p.stored.map((s: any) => s.id), p.storedArmor.length], ['rifle', 'light', 0, 900, [ray], 0]); await out([a]);
  const b = await page(u.cookie, { stored: ray }); await b.hear('lobby'); const again = await begin([b]); assert.equal(again.bits[0]!.weapon.id, 'pistol', 'it is worth more than what fits'); assert.equal((await get('/api/me', u.cookie)).stored.length, 1, 'so it stays at home'); await out([b]);
});

test('going away before it starts costs nothing, and somebody with two pages is one', async () => {
  const u = await signUp(), gun = keep(u.id, 'weapon', 'rifle'), a = await page(u.cookie, { stored: gun }); await a.hear('lobby'); const b = await page(u.cookie, { stored: gun }); assert.equal((await a.hear('error')).code, 'elsewhere'); await a.closed; assert.equal((await b.hear('lobby')).people, 1);
  await out([b]); assert.equal(server.rooms.lobbies.waiting.length, 0); assert.equal((await get('/api/me', u.cookie)).stored.length, 1);
});

test('the winner takes home the bugs in jars, and whoever falls does not, whatever the prize', async () => {
  const u = await signUp(), v = await signUp(), pets = async (c: string) => (await get('/api/me/plot', c)).pets.map((p: any) => p.kind), a = await page(u.cookie), b = await page(v.cookie); await b.hear('lobby', (m) => m.people === 2); const { sim, bits: [me, other] } = await begin([a, b]) as { sim: any; bits: [Bit, Bit] };
  me.caught = ['shell']; other.caught = ['leak']; me.life.won = other.life.won = 700; for (const q of bots(sim)) sim.hurt(q, 9999, me); sim.hurt(other, 9999, me); const lost = await b.hear('end'); assert.deepEqual([lost.place, lost.prize! > 0, lost.pets], [2, true, undefined]); await until(() => sim.round.winner === me, 'it wins'); sim.round.victory = 0;
  assert.deepEqual((await a.hear('end')).pets, ['shell']); assert.deepEqual([await pets(u.cookie), await pets(v.cookie)], [['shell'], []]); await out([a, b]);
});

test('the winner takes everything home with the prize, and the statistics know', async () => {
  const u = await signUp(), a = await page(u.cookie); await a.hear('lobby'); const { sim, bits: [me] } = await begin([a]) as { sim: any; bits: [Bit] }; me.tokens = 500; me.life.won = 700; for (const b of bots(sim)) sim.hurt(b, 9999, me); await until(() => sim.round.winner === me, 'it wins'); sim.round.victory = 0;
  const end = await a.hear('end'), p = await get('/api/me', u.cookie), took = end.summary.tokens; assert.deepEqual([end.how, end.place, end.of, end.prize, end.bonus, p.tokens], ['uploaded', 1, ELIMINATION.size, ELIMINATION.prizes[0], undefined, took + ELIMINATION.prizes[0] + DAILY]); assert.ok(took >= 500);
  assert.deepEqual([p.totals.rounds, p.totals.round_wins, p.totals.round_top, p.totals.round_best, p.totals.uploads, p.totals.best_upload], [1, 1, 1, 1, 1, took], 'the prize is not a record'); await out([a]);
  // A worse one does not change the best place.
  const b = await page(u.cookie); await b.hear('lobby'); const two = await begin([b]); two.sim.hurt(two.bits[0]!, 9999, bots(two.sim)[0]!); const lost = await b.hear('end'); assert.deepEqual([lost.how, lost.place, lost.prize, lost.by?.bit !== undefined], ['deleted', ELIMINATION.size, undefined, true]);
  const q = await get('/api/me', u.cookie); assert.deepEqual([q.totals.rounds, q.totals.round_wins, q.totals.round_best, q.tokens], [2, 1, 1, p.tokens]); await out([b]);
});

test('near the end, half of what one carries and the prize of the place go home, also for a guest who creates an account', async () => {
  const u = await signUp(), a = await page(u.cookie), g = await page(); await a.hear('lobby'); await g.hear('lobby'); const { sim, bits: [me, guest] } = await begin([a, g]) as { sim: any; bits: [Bit, Bit] };
  for (const b of bots(sim).slice(2)) sim.wiped(b); assert.equal(sim.bits.filter((b: Bit) => !b.gone).length, 4); for (const b of [me, guest]) { b.tokens = 200; b.life.won = 90; }
  sim.hurt(guest, 9999, bots(sim)[0]); const e = await g.hear('end'); assert.deepEqual([e.how, e.place, e.summary.tokens, e.prize, typeof e.claim, e.saved], ['deleted', 4, 100, Math.min(90, ELIMINATION.prizes[3]), 'string', false]);
  sim.hurt(me, 9999, bots(sim)[0]); const m = await a.hear('end'), p = await get('/api/me', u.cookie); assert.deepEqual([m.how, m.place, m.summary.tokens, m.prize, p.tokens], ['deleted', 3, 100, 90, 190]); assert.deepEqual([p.totals.uploads ?? 0, p.totals.deaths, p.totals.best_upload ?? 0, p.totals.round_best, p.totals.round_top], [0, 1, 0, 3, 1], 'it is not an upload');
  const made = await post('/api/signup', { name: `last_${++n}`, password: 'correct horse', claim: [e.claim] }); assert.equal(made.body.claimed, true); const mine = await get('/api/me', made.cookie); assert.deepEqual([mine.tokens, mine.totals.round_best, mine.totals.deaths, mine.totals.uploads ?? 0], [100 + Math.min(90, ELIMINATION.prizes[3]), 4, 1, 0]); await out([a, g]);
});

test('whoever is out looks at the others, and does not come back to the same one', async () => {
  const u = await signUp(), a = await page(u.cookie), b = await page(); await a.hear('lobby'); await b.hear('lobby'); const { room, sim, bits: [me, other] } = await begin([a, b]) as { room: any; sim: any; bits: [Bit, Bit] };
  sim.hurt(me, 9999, other); await a.hear('end'); a.send({ t: 'seen' }); const seen = await a.hear('s', (s) => s.me === null && s.round?.[12] === other.id); assert.ok(seen); assert.ok((await a.hear('s', (s) => s.bits.some((r) => r[0] === other.id))).round!);
  a.send({ t: 'watch' }); await a.hear('s', (s) => !!s.round && s.round[12] !== other.id && s.round[12] > 0); a.send({ t: 'again', entry: 0 }); await new Promise((ok) => setTimeout(ok, 60)); assert.ok(me.gone);
  // Another one is another match.
  const c = await page(u.cookie); assert.equal((await c.hear('lobby')).people, 1); await until(() => ![...room.players].some((p: any) => p.account === u.id), 'it has left the other one'); assert.ok(!other.gone); await out([b, c]);
});

test('a cut in the middle goes back to the same bit, and in the next one nobody is twice', async () => {
  const u = await signUp(), a = await page(u.cookie); await a.hear('lobby'); const { bits: [me] } = await begin([a]) as { bits: [Bit] }; a.ws.close(1001); await a.closed;
  const b = await page(u.cookie, { resume: '' }); const w = await b.hear('welcome'); assert.deepEqual([w.back, w.id, w.mode], [1, me.id, 'elimination']);
  // Asking for another one while it is alive goes back to it too.
  const c = await page(u.cookie); assert.equal((await c.hear('welcome')).id, me.id); await out([c]);
});

test('a private one waits for whoever created it, is called by its code and is there for the next', async () => {
  const code = (await post('/api/rooms', { mode: 'elimination', bots: 'easy' })).body.code as string; assert.deepEqual([(await post('/api/rooms/look', { code: code.toLowerCase() })).body.mode, (await post('/api/rooms/look', { code: 'NOBODY' })).status], ['elimination', 404]);
  const u = await signUp(), gun = keep(u.id, 'weapon', 'rifle'), a = await page(u.cookie, { stored: gun, mode: undefined }, `?room=${code}`), b = await page('', { mode: undefined }, `?room=${code.toLowerCase()}`), host = await a.hear('lobby', (m) => m.people === 2), guest = await b.hear('lobby');
  assert.deepEqual([host.host, host.seconds, host.code, host.names?.[0], guest.host], [1, null, code, u.name, undefined]); b.send({ t: 'start' }); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(b.last('welcome'), undefined, 'only the host'); a.send({ t: 'start' });
  const { room, sim, bits: [me, other] } = await inside([a, b]) as { room: any; sim: any; bits: [Bit, Bit] }; const w = a.last('welcome')!; assert.deepEqual([w.private, w.room, room.players.size, me.weapon.id], [true, code, 2, 'rifle']);
  // Whoever comes late is in the next one, which cannot start yet.
  const c = await page('', { mode: undefined }, `?room=${code}`), late = await c.hear('lobby'); assert.deepEqual([late.playing, late.host], [1, 1]); c.send({ t: 'start' }); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(c.last('welcome'), undefined);
  me.tokens = 300; me.life.won = 300; for (const x of [...bots(sim), other]) sim.hurt(x, 9999, me); sim.round.victory = 0; const end = await a.hear('end'); assert.deepEqual([end.place, end.saved, end.prize], [1, false, undefined]); const p = await get('/api/me', u.cookie); assert.deepEqual([p.tokens, p.stored.length, p.totals.rounds], [0, 1, undefined], 'nothing of it counts');
  await out([a, b]); await c.hear('lobby', (m) => !m.playing); c.send({ t: 'start' }); assert.equal((await c.hear('welcome')).room, code); await out([c]);
});

test('an update ends it, and nobody waits for one that is not going to start', async () => {
  const s = patient(await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'other') }, dir), { passwords: new QuickPasswords() })), old = server; server = s;
  try {
    const a = await page(); await a.hear('lobby'); const { bits: [me] } = await begin([a]) as { bits: [Bit] }; me.tokens = 80; const b = await page(); await b.hear('lobby'); s.rooms.warn(0.3); assert.equal((await b.hear('error')).code, 'updating');
    const end = await a.hear('end'); assert.deepEqual([end.how, end.cut, end.summary.tokens, end.place], ['uploaded', 1, 80, undefined]); const c = await page(); assert.equal((await c.hear('error')).code, 'updating');
  } finally { server = old; await s.close(); }
});

/** A public waiting room with its own clock: what it says, when it started and with how many. */
function hall(near = () => false) {
  let now = 0; const started: [number, number][] = [], said: Extract<ServerMessage, { t: 'lobby' }>[] = [], lobbies = new Lobbies((_l: Lobby, who: Waiter[]) => { started.push([now / 1000, who.length]); return true; }, () => false, () => now); lobbies.near = near;
  const to = (seconds: number) => { for (; now < seconds * 1000; now += 50) lobbies.tick(); lobbies.tick(); };
  return { lobbies, started, said, to, come: () => lobbies.enter(lobbies.public, { account: null, address: '', name: 'x', say: (m) => { said.push(m); }, refuse() {} }) };
}
const { quiet, likely, wait: most } = ELIMINATION;

test('with nobody else around it starts at once, and each one who comes gives the rest a moment', () => {
  const alone = hall(); alone.come(); assert.equal(alone.said[0]!.seconds, quiet); alone.to(20); assert.deepEqual(alone.started, [[quiet, 1]]);
  const two = hall(); two.come(); two.to(2); two.come(); two.to(20); assert.deepEqual(two.started, [[2 + quiet, 2]]);
  const many = hall(); for (let s = 0; s < most; s += 2) { many.to(s); many.come(); } many.to(30); assert.deepEqual(many.started, [[most, 8]], 'but never for ever');
  const full = hall(); for (let i = 0; i < ELIMINATION.size; i++) assert.equal(full.come(), null); assert.equal(full.come(), 'full'); full.to(0); assert.deepEqual(full.started, [[0, ELIMINATION.size]], 'with everybody in there is nothing to wait for');
});

test('it waits longer if somebody is choosing or has just fallen, and says so, but only for a while', () => {
  const o = hall(); o.lobbies.choosing(); o.come(); o.to(1); assert.equal(o.said.at(-1)!.more, undefined, 'the one who asked before is the one who has come in'); o.lobbies.choosing(); o.to(1.1); assert.deepEqual([o.said.at(-1)!.more, o.said.at(-1)!.seconds], [1, likely - 1]);
  for (let s = 1; s < 12; s++) { o.to(s); o.lobbies.choosing(); } assert.deepEqual(o.started, [[likely, 1]], 'whoever leaves that window open does not stop it');
  const near = hall(() => true); near.come(); assert.deepEqual([near.said[0]!.seconds, near.said[0]!.more], [likely, 1]); near.to(20); assert.deepEqual(near.started, [[likely, 1]]);
  // Everybody leaves, and the next one starts from the beginning.
  const again = hall(), one: Waiter = { account: null, address: '', name: 'x', say() {}, refuse() {} }; again.lobbies.enter(again.lobbies.public, one); again.to(2); again.lobbies.leave(one); again.to(9); assert.deepEqual(again.started, []); again.come(); again.to(20); assert.deepEqual(again.started, [[9 + quiet, 1]]);
});

test('the server notices who is choosing and who has just fallen, and playing again alone is not somebody else', async () => {
  const { lobbies } = server.rooms, slow = lobbies.pace; lobbies.pace = { quiet: 10, likely: 20, wait: PATIENT };
  try {
    const a = await page(), first = await a.hear('lobby'); assert.deepEqual([first.seconds, first.more], [10, undefined]); await get('/api/modes'); assert.ok((await a.hear('lobby', (m) => !!m.more)).seconds! > 15); await out([a]); const d = await page(); await d.hear('lobby'); assert.ok((await get('/api/modes')).elimination.seconds > 15, 'whoever is choosing already sees the longer one'); await out([d]); const e = await page(); await e.hear('lobby');
    const { sim, bits: [me] } = await begin([e]); sim.hurt(me, 9999, bots(sim)[0]); await e.hear('end'); const b = await page(); assert.equal((await b.hear('lobby')).more, 1); await out([b]);
    await out([e]); const c = await page(); assert.equal((await c.hear('lobby')).more, undefined); await out([c]);
  } finally { lobbies.pace = slow; }
});

test('eliminations never take the room of the endless match', async () => {
  const s = patient(await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'small'), MAX_ROOMS: '2', ROOM_SIZE: '10' }, dir), { passwords: new QuickPasswords() })), old = server; server = s;
  try {
    const a = await page(), told = await a.hear('lobby'); assert.equal(told.of, 10, 'a small server has small ones'); const { sim } = await begin([a]); assert.equal(sim.bits.length, 10);
    const b = await page(); assert.equal((await b.hear('error')).code, 'full'); const k = await page('', { mode: 'king' }); assert.equal((await k.hear('welcome')).mode, 'king'); await out([a, k]);
  } finally { server = old; await s.close(); }
});

test('the prize of a guest waits for an account even if nothing else is left, and nobody uses the name of another', async () => {
  const u = await signUp(), code = (await post('/api/rooms', { mode: 'elimination' })).body.code as string, x = await page('', { mode: undefined, name: u.name }, `?room=${code}`), shown = (await x.hear('lobby')).names![0]!; assert.ok(shown !== u.name && shown.startsWith(u.name.slice(0, 5)), shown); x.send({ t: 'leave' }); await x.closed;
  const g = await page(); await g.hear('lobby'); const { sim, bits: [me] } = await begin([g]); for (const b of bots(sim).slice(1)) sim.wiped(b); me.tokens = 0; me.life.won = 700; sim.hurt(me, 9999, bots(sim)[0]);
  const e = await g.hear('end'); assert.deepEqual([e.place, e.summary.tokens, e.prize, typeof e.claim], [2, 0, ELIMINATION.prizes[1], 'string']); const made = await post('/api/signup', { name: `last_${++n}`, password: 'correct horse', claim: [e.claim] }); assert.equal((await get('/api/me', made.cookie)).tokens, ELIMINATION.prizes[1]); await out([g]);
});

test('asking for another life in an elimination takes nothing out of the inventory', async () => {
  const u = await signUp(), gun = keep(u.id, 'weapon', 'rifle'), a = await page(u.cookie); await a.hear('lobby'); const { sim, bits: [me] } = await begin([a]); sim.hurt(me, 9999, bots(sim)[0]); await a.hear('end'); a.send({ t: 'again', entry: 0, stored: gun }); await new Promise((ok) => setTimeout(ok, 60)); assert.ok(me.gone); assert.equal((await get('/api/me', u.cookie)).stored.length, 1); await out([a]);
});

test('those who wait hear something every few seconds', () => {
  let now = 0, said = 0; const lobbies = new Lobbies(() => true, () => false, () => now); lobbies.open('AAAAAA', '', 'mixed'); lobbies.enter(lobbies.private.get('AAAAAA')!, { account: null, address: '', name: 'x', say() { said++; }, refuse() {} }); for (let i = 0; i < 100; i++) { now += 200; lobbies.tick(); } assert.equal(said, 6);
});

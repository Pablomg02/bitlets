import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { FRIENDS, PROTOCOL, RESUME_SECONDS, SnapshotReader, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { Friends } from '../src/match/friends.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-friends-')), passwords = new QuickPasswords(), SIZE = 12;
let server: RunningServer;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: String(SIZE), MAX_ROOMS: '12', MAX_PER_ADDRESS: '200', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords }); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const until = async (test: () => unknown, what = 'it happened') => { for (const stop = Date.now() + 5000; !test(); await sleep(5)) assert.ok(Date.now() < stop, `never: ${what}`); };
const post = async (path: string, body: object = {}, on = server) => { const r = await fetch(`http://localhost:${on.port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };
/** Straight from the server: one address only gets so many. */
let from = 0; const invite = (owner = `net-${++from}`) => server.rooms.friends.invite(owner)!;
const team = (code: string) => server.rooms.friends.find(code)!, members = (code: string) => server.rooms.friends.members(team(code));
let n = 0; const signUp = async () => (await post('/api/signup', { name: `pal_${++n}`, password: 'correct horse' })).cookie;

class Page {
  ws!: WebSocket; reader = new SnapshotReader(); log: ServerMessage[] = []; name: string; cookie: string; private on: RunningServer;
  constructor(name: string, cookie = '', on = server) { this.name = name; this.cookie = cookie; this.on = on; }
  /** The answer to a request to join: in, or why not. */
  async open(o: Record<string, unknown> = {}, query = ''): Promise<Of<'welcome'> | Of<'error'> | Of<'end'>> {
    this.log = []; this.reader = new SnapshotReader(); const ws = (this.ws = new WebSocket(`ws://localhost:${this.on.port}/ws${query}`, { headers: { cookie: this.cookie } }));
    ws.on('error', () => {}); ws.on('message', (d, binary) => { this.log.push(binary ? this.reader.read(d as Buffer) : JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
    ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: this.name, look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...o }));
    const answer = () => this.log.find((m): m is Of<'welcome'> | Of<'error'> | Of<'end'> => m.t === 'welcome' || m.t === 'error' || m.t === 'end'); await until(answer, 'an answer'); return answer()!;
  }
  async enter(o: Record<string, unknown> = {}, query = '') { const w = await this.open(o, query); if (w.t !== 'welcome') throw new Error(`Refused: ${JSON.stringify(w)}`); return w; }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)); }
  get player() { for (const r of this.on.rooms.rooms.values()) for (const p of r.players) if (p.bit.name === this.name) return p; throw new Error(`${this.name} is not playing`); }
  get bit() { return this.player.bit; }
  heard(code: string) { return this.log.some((m) => m.t === 'notice' && m.code === code); }
  async leave() { this.send({ t: 'leave' }); await new Promise((ok) => { if (this.ws.readyState === 3) ok(0); else this.ws.once('close', ok); }); }
}
const pages: Page[] = [], person = (name: string, cookie?: string, on?: RunningServer) => { const p = new Page(`${name}-${++n}`, cookie, on); pages.push(p); return p; };
const everybodyOut = async () => { for (const p of pages.splice(0)) if (p.ws?.readyState === 1) await p.leave(); };

test('whoever opens the link plays in the same public match and team, comes late or not, and what they upload counts', async () => {
  const code = (await post('/api/friends')).body.code as string; assert.match(code, /^[A-Z2-9]{16}$/); assert.deepEqual((await post('/api/friends/look', { code })).body, { names: [] });
  const cookie = await signUp(), a = person('a', cookie), b = person('b'), w = await a.enter({ friends: code }); assert.deepEqual([w.private, w.friends], [false, code]); a.name = 'pal_1';
  // From another match, and written by hand.
  await sleep(60); const v = await b.enter({ friends: code.toLowerCase() }); assert.equal(v.room, w.room); assert.ok(a.bit.crew && a.bit.crew === b.bit.crew); await until(() => a.heard('friend_in')); assert.deepEqual((await post('/api/friends/look', { code })).body, { names: ['pal_1', b.name] });
  await until(() => b.log.some((m) => m.t === 's' && m.friends?.[0]?.[1] === 'pal_1')); assert.ok(Math.hypot(a.bit.x - b.bit.x, a.bit.y - b.bit.y) < 1500);
  a.bit.shield = 60; a.bit.tokens = 44; a.send({ t: 'upload' }); await until(() => a.bit.upload); a.bit.upload!.done = 99; await until(() => a.log.some((m) => m.t === 'end')); const end = a.log.find((m) => m.t === 'end') as Of<'end'>; assert.deepEqual([end.saved, end.balance], [true, 44]); await until(() => b.heard('friend_up'));
  // And comes back, from the final screen.
  a.send({ t: 'again', entry: 0 }); await until(() => !a.bit.gone); assert.equal(a.bit.crew, b.bit.crew); assert.ok(a.bit.life.pacts === 0); await everybodyOut();
});

test('one who is deleted comes back to the team, from the final screen or from the menu', async () => {
  const code = invite(), a = person('a'), b = person('b'); await a.enter({ friends: code }); await b.enter({ friends: code }); const { crew } = a.bit, sim = [...server.rooms.rooms.values()].find((r) => r.players.has(a.player))!.sim;
  const fall = () => { b.bit.shield = 0; sim.hurt(b.bit, 999, sim.bugs[0]!); assert.ok(b.bit.gone); }; fall(); await until(() => a.heard('friend_deleted'));
  b.send({ t: 'again', entry: 0 }); await until(() => !b.bit.gone); assert.equal(b.bit.crew, crew); assert.ok(sim.sameTeam(a.bit, b.bit));
  fall(); await b.leave(); await until(() => a.heard('friend_left')); assert.deepEqual(members(code).map((p) => p.bit.name), [a.name]); await b.enter({ friends: code }); assert.equal(b.bit.crew, crew); await everybodyOut();
});

test('three at most, and whoever leaves is a rival like any other', async () => {
  const code = invite(), [a, b, c, d] = ['a', 'b', 'c', 'd'].map((k) => person(k)) as [Page, Page, Page, Page]; for (const p of [a, b, c]) await p.enter({ friends: code });
  assert.deepEqual(await d.open({ friends: code }), { t: 'error', code: 'team_full' }); await c.leave(); await d.enter({ friends: code });
  const w = await c.enter({}); assert.deepEqual([w.friends, c.bit.crew], [undefined, 0]); await everybodyOut();
});

test('a link that is not good says so, whatever it is, and guessing gets nowhere', async () => {
  const p = person('p'); for (const friends of ['', 'ABCDEF', 'A'.repeat(16), 7, null, {}, ['x'], '__proto__', 'x'.repeat(3000)]) assert.deepEqual(await p.open({ friends }), { t: 'error', code: 'no_team' }, JSON.stringify(friends));
  assert.equal((await post('/api/friends/look', { code: { toString: 1 } })).status, 404);
  // Nor does the code of a public match, or of the match where the friends are.
  const code = invite(), a = person('a'), w = await a.enter({ friends: code }); assert.deepEqual(await p.open({}, `?room=${w.room}`), { t: 'error', code: 'no_room' }); assert.deepEqual(await p.open({ friends: w.room }), { t: 'error', code: 'no_team' });
  assert.ok(!JSON.stringify(a.log.filter((m) => m.t === 's')).includes(code)); const answers = []; for (let i = 0; i < 70; i++) answers.push((await post('/api/friends/look', { code: `GUESS${i}` })).status); assert.ok(answers.includes(429)); await everybodyOut();
});

test('an invitation ends with the team', () => {
  let now = 0; const friends = new Friends(() => now), code = friends.invite('x')!, MINUTE = 60_000, room = { players: new Set<object>(), places: 5, sim: { id: () => 9 } } as never as Parameters<Friends['enter']>[1];
  now = FRIENDS.minutes * MINUTE - 1; assert.ok(friends.find(code)); friends.enter(friends.find(code)!, room); const p = { friends: code } as never; room.players.add(p);
  now += 600 * MINUTE; friends.sweep(); assert.ok(friends.find(code), 'while somebody plays'); now += MINUTE; friends.sweep(); room.players.delete(p); friends.left(code);
  now += FRIENDS.minutes * MINUTE; assert.ok(friends.find(code)); now += 2; assert.equal(friends.find(code), null); friends.sweep(); assert.equal(friends.find(code), null);
});

test('a match keeps places for the friends who are missing, for a while, and never many', async (t) => {
  await sleep(50); const other = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'full'), ROOM_SIZE: String(SIZE), MAX_ROOMS: '2', MAX_PER_ADDRESS: '200' }, dir), { passwords }), all: Page[] = []; t.after(() => other.close());
  const go = async (o = {}) => { const p = new Page(`f-${++n}`, '', other); all.push(p); return { p, w: await p.open(o) }; }, { friends, rooms } = other.rooms, code = friends.invite('home')!, first = await go({ friends: code }); assert.ok(first.w.t === 'welcome'); const room = rooms.get(first.w.room)!;
  // Strangers fill the rest, and then go to another match.
  for (let i = 0; i < SIZE - FRIENDS.most; i++) { const { w } = await go(); assert.ok(w.t === 'welcome' && w.room === first.w.room, `${i}`); } assert.equal(friends.kept(room), 2); const next = await go(); assert.ok(next.w.t === 'welcome' && next.w.room !== first.w.room);
  assert.ok(room.sim.bits.length === SIZE, 'bots take the places meanwhile'); const second = await go({ friends: code }); assert.ok(second.w.t === 'welcome' && second.w.room === first.w.room); assert.equal(friends.kept(room), 1);
  // When the time is up anybody can have it, and the friend who comes later is told.
  friends.find(code)!.keeps = 0; assert.equal(friends.kept(room), 0); const stranger = await go(); assert.ok(stranger.w.t === 'welcome' && stranger.w.room === first.w.room); assert.deepEqual((await go({ friends: code })).w, { t: 'error', code: 'match_full' });
  // One who leaves can come back: the place is kept again.
  await second.p.leave(); assert.equal(friends.kept(room), 2); assert.ok((await go()).w.t === 'welcome'); assert.equal(room.places, 1); assert.ok((await go({ friends: code })).w.t === 'welcome');
  // Whoever asks for many invitations does not get more than two places, and all of them together no more than a quarter.
  const second_ = rooms.get(next.w.t === 'welcome' ? next.w.room : '')!; for (let i = 0; i < 3; i++) await go({ friends: friends.invite('greedy')! }); assert.equal(friends.kept(second_), 2); for (let i = 0; i < 2; i++) await go({ friends: friends.invite(`other-${i}`)! }); assert.equal(friends.kept(second_), SIZE / 4);
  assert.ok(room.players.size <= SIZE); for (const p of all) p.ws.terminate();
});

test('the first one goes where all of them fit', async () => {
  const w = await person('x').enter(), room = server.rooms.rooms.get(w.room)!; while (room.places > 2) await person('x').enter();
  const code = invite(), a = person('a'), v = await a.enter({ friends: code }); assert.notEqual(v.room, w.room); assert.equal((await person('y').enter()).room, w.room, 'and the rest still fill the other one'); await everybodyOut();
});

test('a cut does not take anybody out of the team, and closing the page leaves the place free', async () => {
  const code = invite(), a = person('a'), b = person('b'), c = person('c'), w = await a.enter({ friends: code }); await b.enter({ friends: code }); await c.enter({ friends: code }); const { bit, player } = a;
  a.ws.terminate(); await until(() => !player.ws); const d = person('d'); assert.deepEqual(await d.open({ friends: code }), { t: 'error', code: 'team_full' }); const back = await a.enter({ friends: code, resume: w.resume }); assert.deepEqual([back.id, back.friends], [bit.id, code]);
  // The browser says that it leaves the page. The bit stays where it was, as always, and it is nobody's rival.
  a.ws.close(1001); await until(() => !player.ws); assert.equal(bit.gone, false); const again = person('a2'); const v = await again.enter({ friends: code }); assert.notEqual(v.id, bit.id); assert.equal(again.bit.crew, bit.crew); assert.equal(members(code).length, 3);
  player.awaySince! -= RESUME_SECONDS * 1000; await until(() => bit.gone); await everybodyOut();
});

test('whoever comes back to a bit after leaving the page has its place if nobody has taken it, and is not in the team otherwise', async () => {
  const code = invite(), a = person('a'), b = person('b'), c = person('c'), w = await a.enter({ friends: code }); await b.enter({ friends: code }); await c.enter({ friends: code }); const { bit, player } = a, { crew } = bit;
  a.ws.close(1001); await until(() => !player.ws); const back = await a.enter({ resume: w.resume }); assert.deepEqual([back.id, back.friends, bit.crew, members(code).length], [bit.id, code, crew, 3]);
  a.ws.close(1001); await until(() => !player.ws); const d = person('d'); await d.enter({ friends: code }); const late = await a.enter({ resume: back.resume });
  assert.deepEqual([late.id, late.friends, bit.crew, members(code).length], [bit.id, undefined, 0, 3]); assert.equal(server.rooms.friends.members(team(code)).includes(player), false);
  assert.equal([...team(code).room!.players].filter((p) => p.bit.crew === crew).length, 3); await until(() => b.heard('friend_left'), 'the others hear it'); await everybodyOut();
});
test('an account with a match going returns to it, and to the friends once it is over', async () => {
  const cookie = await signUp(), code = invite(), a = person('a'), mine = person('me', cookie), alone = await mine.enter(); mine.name = `pal_${n - 2}`; await a.enter({ friends: code });
  const player = [...server.rooms.rooms.get(alone.room)!.players].find((p) => p.bit.id === alone.id)!, link = new Page('link', cookie); pages.push(link); const w = await link.enter({ friends: code }); assert.deepEqual([w.id, w.friends], [alone.id, undefined]); assert.equal(player.bit.crew, 0);
  server.rooms.rooms.get(alone.room)!.sim.forfeit(player.bit); const other = new Page('other', cookie); pages.push(other); const v = await other.enter({ friends: code }); assert.equal(v.friends, code); await until(() => link.log.some((m) => m.t === 'error' && m.code === 'elsewhere')); assert.equal(members(code).length, 2);
  // Opening the game in another tab is the same bit, still with them.
  const tab = new Page('tab', cookie); pages.push(tab); const u = await tab.enter(); assert.deepEqual([u.id, u.friends], [v.id, code]); assert.equal(members(code).length, 2); await everybodyOut();
});

test('private matches know nothing about it, and one address only gets so many invitations', async () => {
  const { code } = (await post('/api/rooms')).body, p = person('p'), w = await p.enter({}, `?room=${code}`); assert.deepEqual([w.private, w.friends, p.bit.crew], [true, undefined, 0]); await everybodyOut();
  const codes = []; for (let i = 0; i < 12; i++) codes.push((await post('/api/friends')).status); assert.ok(codes.includes(200) && codes.at(-1) === 429);
});

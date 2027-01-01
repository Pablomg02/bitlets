import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { PROTOCOL, RESUME_SECONDS, type Away, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import type { Player, Room } from '../src/match/room.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-away-')); let server: RunningServer, base: string, n = 0;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); base = `http://localhost:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const post = async (path: string, body: object, cookie = '', method = 'POST') => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }); return { body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };
const away = async (cookie = '', token?: string) => (await post('/api/away', { ...(token === undefined ? {} : { token }) }, cookie)).body as Away, seen = (cookie = '', token?: string) => post('/api/away', { seen: true, ...(token === undefined ? {} : { token }) }, cookie);
const signUp = async () => (await post('/api/signup', { name: `walker_${++n}`, password: 'correct horse' })).cookie;
const until = async <T>(get: () => T | null | undefined | false, what: string): Promise<T> => { for (const stop = Date.now() + 5000; ; await new Promise((ok) => setTimeout(ok, 5))) { const v = get(); if (v) return v; assert.ok(Date.now() < stop, what); } };
async function play(cookie = '', o: object = {}, query = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${query}`, { headers: { cookie } }), log: ServerMessage[] = []; ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok)); const closed = new Promise<number>((ok) => ws.on('close', ok));
  ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'Tester', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...o } as ClientMessage));
  const hear = <T extends ServerMessage['t']>(t: T) => until(() => log.find((m): m is Extract<ServerMessage, { t: T }> => m.t === t), `no ${t}`); return { ws, log, closed, hear };
}
/** Somebody who is playing, in peace and with something to lose. */
async function busy(cookie = '', query = '') {
  const c = await play(cookie, {}, query), w = await c.hear('welcome'), room = server.rooms.rooms.get(w.room)!, player = [...room.players].find((p) => p.bit.id === w.id)!; room.sim.bugs = []; room.sim.loot = []; room.sim.bits = room.sim.bits.filter((b) => !b.bot);
  const rifle = { id: 'rifle' as const, skin: 'mint' as const }; Object.assign(player.bit, { x: 2820, y: 5060, shield: 999, tokens: 120, weapon: rifle, found: rifle, armor: { id: 'light', points: 20 }, patches: ['smoke'] }); return { ...c, w, room, player, token: w.resume };
}
/** Closes the page, as a browser does. */
const leave = async ({ ws, player }: { ws: WebSocket; player: Player }) => { ws.close(1001); await until(() => player.awaySince !== null, 'still there'); };
const tooLate = async ({ player, room }: { player: Player; room: Room }) => { player.awaySince! -= RESUME_SECONDS * 1000; await until(() => !room.players.has(player), 'still waiting'); };

for (const guest of [false, true]) test(`${guest ? 'a guest' : 'an account'} hears that the bit is still there, goes back to it or learns how it ended, once`, async () => {
  const cookie = guest ? '' : await signUp(), a = await busy(cookie), key = guest ? a.token : undefined; assert.deepEqual(await away(cookie, key), { bit: null, end: null, room: null, busy: 1 }, 'nothing to say while they play');
  await leave(a); const there = await away(cookie, key); assert.ok(there.bit!.seconds! > RESUME_SECONDS - 5 && there.bit!.seconds! <= RESUME_SECONDS); assert.equal(there.end, null);
  assert.deepEqual(await away(guest ? '' : await signUp(), guest ? 'another' : undefined), { bit: null, end: null, room: null }, 'nobody else is told');
  const b = await play(cookie, { resume: key ?? '' }), again = await b.hear('welcome'); assert.deepEqual([again.id, again.back, a.player.bit.tokens], [a.w.id, 1, 120]); assert.equal(a.w.back, undefined);
  const now = guest ? again.resume : undefined; await leave({ ws: b.ws, player: a.player }); await tooLate(a);
  const { end, bit } = await away(cookie, now); assert.equal(bit, null); assert.deepEqual([end!.how, end!.away, end!.by, end!.summary.lost], ['deleted', 1, undefined, 120]);
  assert.deepEqual(end!.left, { weapon: { id: 'rifle', skin: 'mint' }, armor: { id: 'light', points: 20 }, supplies: { patches: ['smoke'], ammo: end!.left!.supplies!.ammo } });
  // A page that comes back by itself is told too, and it does not start another life without a word.
  const c = await play(cookie, { resume: now ?? '' }); assert.deepEqual(await c.hear('end'), end); await c.closed; assert.ok(!c.log.some((m) => m.t === 'welcome'));
  assert.ok((await away(cookie, now)).end, 'until they have read it'); await seen(cookie, now); assert.equal((await away(cookie, now)).end, null);
});

test('deleted by somebody while away: who did it, before and after the time is up', async () => {
  const cookie = await signUp(), a = await busy(cookie); await leave(a); a.player.bit.shield = 0; a.room.sim.hurt(a.player.bit, 9999, a.room.sim.spawn({ name: 'Foe' }));
  const first = await away(cookie); assert.deepEqual([first.bit, first.end!.by!.bit, first.end!.left!.weapon!.id], [null, 'Foe', 'rifle']);
  await tooLate(a); assert.deepEqual((await away(cookie)).end, first.end); await seen(cookie);
  // Whoever has read it before the time is up does not hear it again.
  const b = await busy(cookie); await leave(b); b.room.sim.forfeit(b.player.bit); await seen(cookie); await tooLate(b); assert.equal((await away(cookie)).end, null);
});

test('a private match says which one it is, and a guest who uploaded alone finds the haul', async () => {
  const code = (await post('/api/rooms', {})).body.code as string, a = await busy('', `?room=${code}`); await leave(a); assert.equal((await away('', a.token)).room, code); await tooLate(a); const r = await away('', a.token); assert.deepEqual([r.room, r.end!.how], [code, 'deleted']);
  const b = await busy(); b.room.sim.toggleUpload(b.player.bit); await leave(b); b.player.bit.upload!.done = 99; await until(() => b.player.bit.gone, 'did not upload'); await tooLate(b);
  const { end } = await away('', b.token); assert.deepEqual([end!.how, end!.claim, end!.summary.tokens], ['uploaded', b.token, 120]);
});

for (const guest of [true, false]) test(`a life that ends on a line that is dead but looks open is told later (${guest ? 'a guest' : 'an account'})`, async () => {
  const cookie = guest ? '' : await signUp(), a = await busy(cookie), key = guest ? a.token : undefined; const line = a.player.ws!; a.player.bit.shield = 0; a.room.sim.hurt(a.player.bit, 9999, a.room.sim.spawn({ name: 'Foe' })); assert.equal(a.player.ws, line, 'the server believes that somebody is there');
  assert.equal((await away(cookie, key)).end!.by!.bit, 'Foe', 'before it gives the line up'); line.terminate(); await until(() => a.player.awaySince !== null, 'still there'); const b = await play(cookie, { resume: a.token }); assert.equal((await b.hear('end')).by!.bit, 'Foe'); b.ws.terminate(); await until(() => a.player.awaySince !== null && !a.player.ws, 'still there'); await tooLate(a);
  const c = await play(cookie, { resume: a.player.resume }); assert.equal((await c.hear('end')).by!.bit, 'Foe'); assert.ok(!c.log.some((m) => m.t === 'welcome'));
});
test('an end that has arrived is not told twice', async () => {
  const cookie = await signUp(), a = await busy(cookie); a.room.sim.forfeit(a.player.bit); await a.hear('end'); a.ws.send('{"t":"seen"}'); await until(() => !a.player.unseen, 'not heard'); a.ws.terminate(); await until(() => a.player.awaySince !== null, 'still there'); await tooLate(a); assert.equal((await away(cookie)).end, null);
});

test('a page left behind in another device does not take the match, and one that was cut does', async () => {
  const cookie = await signUp(), old = await busy(cookie); old.ws.terminate(); await until(() => old.player.awaySince !== null, 'still there'); await tooLate(old); await seen(cookie);
  const phone = await busy(cookie), laptop = await play(cookie, { resume: old.token }); assert.equal((await laptop.hear('error')).code, 'elsewhere'); assert.ok(phone.player.ws && !phone.log.some((m) => m.t === 'error'));
  const same = await play(cookie, { resume: phone.token }); assert.equal((await same.hear('welcome')).back, 1); assert.equal((await phone.hear('error')).code, 'elsewhere'); await leave({ ws: same.ws, player: phone.player });
  const later = await play(cookie, { resume: old.token }); assert.equal((await later.hear('welcome')).back, 1, 'nobody is with it'); later.ws.close(1000);
});

test('a guest is not promised what has expired', async () => {
  const a = await busy(); a.room.sim.toggleUpload(a.player.bit); await leave(a); a.player.bit.upload!.done = 99; await until(() => a.player.bit.gone, 'did not upload'); assert.equal((await away('', a.token)).end!.claim, a.token);
  server.accounts.claims.take(a.token); const { end } = await away('', a.token); assert.deepEqual([end!.claim, end!.expired, end!.how], [undefined, 1, 'uploaded']); await tooLate(a); const b = await play('', { resume: a.token }); assert.equal((await b.hear('end')).expired, 1);
});

test('the bits that wait for somebody count for the limit of an address, and coming back never does', async (t) => {
  const other = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'few'), ROOM_SIZE: '12', MAX_PER_ADDRESS: '3' }, dir), { passwords: new QuickPasswords() }), first = server, at = base; server = other; base = `http://localhost:${other.port}`; t.after(async () => { server = first; base = at; await other.close(); });
  const all = [await busy(), await busy(), await busy()]; for (const a of all) { a.ws.terminate(); await until(() => a.player.awaySince !== null, 'still there'); } const more = await play(); assert.equal((await more.hear('error')).code, 'full'); await more.closed;
  // A cut for everybody behind the same address: all of them come back.
  for (const a of all) assert.equal((await (await play('', { resume: a.token })).hear('welcome')).back, 1); for (const a of all) a.player.ws!.terminate(); await until(() => all.every((a) => a.player.awaySince !== null), 'still there');
  await tooLate(all[0]!); assert.ok(await (await play()).hear('welcome'), 'one has gone');
});

test('whoever leaves on purpose knows it already, and nothing is kept about an account that goes', async () => {
  const cookie = await signUp(), a = await busy(cookie); a.ws.send('{"t":"leave"}'); await a.closed; assert.equal((await away(cookie)).end, null);
  const b = await busy(cookie); await leave(b); await tooLate(b); const id = b.player.account!; assert.ok(server.rooms.away(id, null).end); await post('/api/me', { password: 'correct horse' }, cookie, 'DELETE'); assert.equal(server.rooms.away(id, null).end, null);
});

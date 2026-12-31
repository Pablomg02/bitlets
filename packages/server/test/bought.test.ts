import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { DEFAULT_LOOK, GOODS, PROTOCOL, type Good, type Look, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-bought-')), CHEAP: Good = 'hat:cone', OTHER: Good = 'tag:exe', DEAREST: Good = 'hat:tophat';
let server: RunningServer, base: string, n = 0;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); base = `localhost:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://${base}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
async function someone(tokens: number) {
  const name = `buyer_${++n}`, { cookie } = await call('POST', '/api/signup', { name, password: 'correct horse' }), id = server.accounts.session(cookie.split('=')[1]!)!.account; server.accounts.refund(id, tokens);
  return { name, cookie, id, me: async () => (await call('GET', '/api/me', undefined, cookie)).body, buy: (item: unknown, price: unknown = GOODS[item as Good]) => call('POST', '/api/me/bought', { item, price } as object, cookie) };
}
/** Joins a match, and says how to leave it and what it is wearing. */
async function enter(cookie: string, look: Look, entry = 0) {
  const ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie } }); await new Promise((ok) => ws.once('open', ok));
  const welcome = new Promise<Extract<ServerMessage, { t: 'welcome' }>>((ok) => ws.on('message', (d, binary) => { const m = binary ? null : JSON.parse(String(d)); if (m?.t === 'welcome') ok(m); }));
  ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look, weapon: 'pistol', abilities: ['dash', 'hook'], entry })); const w = await welcome, { bit } = [...server.rooms.rooms.get(w.room)!.players].find((p) => p.bit.id === w.id)!;
  return { bit, leave: async () => { const closed = new Promise((ok) => ws.once('close', ok)); ws.send('{"t":"leave"}'); await closed; } };
}

test('buying takes the tokens and gives the thing for ever, once', async () => {
  const a = await someone(1000), r = await a.buy(CHEAP); assert.equal(r.status, 200); assert.deepEqual([r.body.profile.tokens, r.body.profile.bought], [1000 - GOODS[CHEAP], [CHEAP]]);
  const again = await a.buy(CHEAP); assert.deepEqual([again.status, again.body.error], [409, 'already_bought']); assert.equal((await a.me()).tokens, 1000 - GOODS[CHEAP]);
  await call('PUT', '/api/me/look', { ...DEFAULT_LOOK, hat: 'cone', tag: 'exe' }, a.cookie); assert.deepEqual((await a.me()).look, { ...DEFAULT_LOOK, hat: 'cone' }, 'what it has not bought stays in the shop');
});

test('two tabs at once: neither the same thing twice nor two things with the tokens of one', async () => {
  const a = await someone(GOODS[CHEAP] * 5), same = await Promise.all(Array.from({ length: 6 }, () => a.buy(CHEAP))); assert.deepEqual(same.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409]); assert.equal((await a.me()).tokens, GOODS[CHEAP] * 4);
  const b = await someone(GOODS[OTHER]), both = await Promise.all([b.buy(CHEAP), b.buy(OTHER)]), good = both.find((r) => r.status === 200)!, bad = both.find((r) => r.status !== 200)!; assert.equal(bad.body.error, 'not_enough');
  const { bought, tokens } = await b.me(); assert.equal(bought.length, 1); assert.equal(tokens, GOODS[OTHER] - GOODS[bought[0] as Good]); assert.equal(good.body.profile.tokens, tokens);
});

test('two servers on the same file cannot spend the same tokens either', async () => {
  const a = await someone(GOODS[CHEAP]), session = server.accounts.session(a.cookie.split('=')[1]!)!, { Accounts } = await import('../src/storage/accounts.ts'), db = openDatabase(dir), other = new Accounts(db);
  assert.equal(other.buy({ session }, CHEAP, GOODS[CHEAP]), null); assert.equal(server.accounts.buy({ session }, CHEAP, GOODS[CHEAP]), 'already_bought'); assert.equal(server.accounts.buy({ session }, OTHER, GOODS[OTHER]), 'not_enough'); db.close();
});

test('without enough tokens, with another price or for what does not exist nothing happens', async () => {
  const a = await someone(GOODS[CHEAP] - 1), untouched = async () => { const { tokens, bought } = await a.me(); assert.deepEqual([tokens, bought], [GOODS[CHEAP] - 1, []]); };
  assert.equal((await a.buy(CHEAP)).body.error, 'not_enough'); assert.equal((await a.buy(CHEAP, 1)).body.error, 'new_price');
  for (const odd of ['hat:pirate', 'shape:pill', 'weapon:raygun', '__proto__', 'constructor', '', null, 7, {}, [CHEAP]]) { const r = await a.buy(odd, 0); assert.deepEqual([r.status, r.body.error], [404, 'not_found'], String(odd)); }
  await untouched();
});

test('tokens that are inside a match cannot pay for anything', async () => {
  const a = await someone(600), m = await enter(a.cookie, DEFAULT_LOOK, 500); assert.equal(m.bit.tokens, 500); assert.equal((await a.me()).tokens, 100);
  assert.equal((await a.buy(CHEAP)).body.error, 'not_enough'); await m.leave(); assert.equal((await a.buy(CHEAP)).body.error, 'not_enough', 'and they are lost with the bit'); assert.deepEqual((await a.me()).bought, []);
});

test('a guest and a closed session buy nothing', async () => {
  assert.deepEqual((await call('POST', '/api/me/bought', { item: CHEAP, price: GOODS[CHEAP] })).body.error, 'signed_out');
  const a = await someone(1000), session = server.accounts.session(a.cookie.split('=')[1]!)!; await call('POST', '/api/logout', {}, a.cookie);
  assert.equal((await a.buy(CHEAP)).body.error, 'signed_out'); assert.equal(server.accounts.buy({ session }, CHEAP, GOODS[CHEAP]), 'signed_out', 'nor if it is closed on the way'); assert.equal(server.accounts.profile(a.id)!.tokens, 1000);
});

test('others see in a match what has been bought, and only that', async () => {
  const a = await someone(1000), asks: Look = { ...DEFAULT_LOOK, hat: 'cone', tag: 'exe', trail: 'cable', color: 9 }; await a.buy(CHEAP); await a.buy(OTHER);
  let m = await enter(a.cookie, asks); assert.deepEqual(m.bit.look, { ...DEFAULT_LOOK, hat: 'cone', tag: 'exe' }); await m.leave();
  m = await enter('', asks); assert.deepEqual(m.bit.look, DEFAULT_LOOK, 'a guest'); await m.leave();
});

test('buying does not cost a place in the ranking', async () => {
  const rich = await someone(5_000_000), next = await someone(4_999_999), order = async () => (await call('GET', '/api/leaderboard')).body.slice(0, 2); const before = await order(); assert.deepEqual(before.map((r: { name: string }) => r.name), [rich.name, next.name]);
  await rich.buy(DEAREST); assert.deepEqual(await order(), before); assert.deepEqual([(await rich.me()).rank, (await next.me()).rank], [1, 2]);
});

test('starting over keeps what was bought, the download says it and deleting the account takes it away', async () => {
  const a = await someone(1000); await a.buy(CHEAP); const proof = { password: 'correct horse' }; assert.deepEqual((await call('DELETE', '/api/me/progress', proof, a.cookie)).body.profile.bought, [CHEAP]);
  const data = (await call('GET', '/api/me/export', undefined, a.cookie)).body; assert.deepEqual(data.bought.map(({ item, price }: { item: string; price: number }) => [item, price]), [[CHEAP, GOODS[CHEAP]]]); assert.equal(data.account.spent, GOODS[CHEAP]);
  assert.equal((await call('DELETE', '/api/me', proof, a.cookie)).status, 200); const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); assert.equal(db.prepare('SELECT count(*) AS n FROM bought WHERE account = ?').get(a.id)!.n, 0); db.close();
});

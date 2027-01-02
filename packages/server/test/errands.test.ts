import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { ERRANDS, FIRST_THINGS, LATE, LEAST_HAUL, NO_ERRANDS, PROTOCOL, THINGS, THING_IDS, WEEKLY, newLife, offered, shelfAt, type CityState, type ErrandId, type Life, type PlotState, type ServerMessage, type Thing, type ThingId } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { readAsk } from '../src/storage/errands.ts';
import { mend } from '../src/storage/plots.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-errands-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), KNOWS = `?knows=${THING_IDS.length}`, proof = { password: 'correct horse' };
let server: RunningServer, n = 0, time = Date.parse('2027-01-06T12:00:00Z');
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords(), now: () => time }); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
function sql<T = Record<string, any>>(text: string, ...values: (string | number)[]): T[] { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); try { return db.prepare(text).all(...values) as T[]; } finally { db.close(); } }
const put = (kind: ThingId, x: number, y = 6) => ({ a: 'put', kind, floor: null, x, y, turn: 0 });
async function someone(tokens = 0) {
  const { cookie } = await call('POST', '/api/signup', { name: `porter_${++n}`, ...proof, keep: true }), id = server.accounts.session(cookie.split('=')[1]!)!.account; if (tokens) server.accounts.refund(id, tokens);
  const plot = async () => (await call('GET', `/api/me/plot${KNOWS}`, undefined, cookie)).body as PlotState, ask = (e: string, errand: unknown) => call('POST', `/api/me/plot/errand${KNOWS}`, { ask: { e, id: errand } }, cookie), build = (o: object, cost: number) => call('POST', `/api/me/plot${KNOWS}`, { do: o, cost }, cookie);
  return { cookie, id, plot, ask, build, tokens: async () => (await call('GET', '/api/me', undefined, cookie)).body.tokens as number, lives: (life: Partial<Life>, ending: 'uploaded' | 'deleted' = 'deleted', won = 0) => server.accounts.record(id, { life: { ...newLife(), ...life }, ending, tokens: won }).errand, /** Has it done and waiting. */ done: async (e: ErrandId) => { await ask('choose', e); assert.equal(server.accounts.record(id, { life: { ...newLife(), boxes: 99, metres: 9e6, pacts: 9, bugs: { worm: 99, miner: 99 } }, ending: 'deleted', tokens: 0 }).errand!.value, ERRANDS[e].goal); } };
}
/** Goes into a match, alone and without bugs. */
async function play(cookie: string, room = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room ? `?room=${room}` : ''}`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok())); ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)), wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 400; i++) { const m = log.find((m) => m.t === t); if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  send({ t: 'join', v: PROTOCOL, name: 'Porter', look: {}, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 }); const w = await wait('welcome'), inside = server.rooms.rooms.get(w.room)!, bit = [...inside.players].find((q) => q.bit.id === w.id)!.bit; inside.sim.bugs = []; inside.sim.bits = inside.sim.bits.filter((b) => !b.bot); bit.shield = 999;
  return { bit, sim: inside.sim, send, wait, /** Opens a box for real. */ open: async () => { const box = inside.sim.boxes.find((o) => !o.gone && !o.open)!; Object.assign(bit, { x: box.x + 10, y: box.y + 10 }); await sleep(120); send({ t: 'use' }); for (let i = 0; i < 400 && !box.open; i++) await sleep(10); assert.ok(box.open); }, falls: () => { bit.shield = 0; inside.sim.hurt(bit, 9999, inside.sim.spawn({ name: 'Foe' })); }, leave: async () => { send({ t: 'leave' }); await closed; } };
}

test('an errand goes on with what happens in a public match, and the last screen says it', async () => {
  const a = await someone(); assert.deepEqual((await a.plot()).errands, NO_ERRANDS); assert.deepEqual((await a.ask('choose', 'boxes')).body.errands, { now: 'boxes', values: {} });
  const m = await play(a.cookie); await m.open(); m.falls(); assert.deepEqual((await m.wait('end')).errand, { id: 'boxes', value: 1 }, 'also when one is deleted'); await m.leave(); assert.deepEqual((await a.plot()).errands, { now: 'boxes', values: { boxes: 1 } });
  // Another life in which nothing of it happens says nothing.
  const q = await play(a.cookie); q.falls(); assert.equal((await q.wait('end')).errand, undefined); await q.leave();
});
test('nothing of a private match counts', async () => {
  const a = await someone(); await a.ask('choose', 'boxes'); const { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, m = await play(a.cookie, code); await m.open(); assert.equal(m.bit.life.boxes, 1); m.falls(); const end = await m.wait('end'); assert.deepEqual([end.saved, end.errand], [false, undefined]); await m.leave(); assert.deepEqual((await a.plot()).errands!.values, {});
});
test('the last screen of a public match says what it has brought to the city, and a private one brings nothing', async () => {
  const a = await someone(), { name } = (await call('GET', '/api/me', undefined, a.cookie)).body, ends = async (room = '') => { const m = await play(a.cookie, room); m.bit.life.bugs = { worm: 3 }; m.falls(); const { helped } = await m.wait('end'); await m.leave(); return helped; }, own = async () => ((await call('GET', '/api/me/city', undefined, a.cookie)).body as CityState).monument!.own;
  assert.equal((await call('POST', '/api/me/city/enter', { as: name }, a.cookie)).status, 200); const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.exec('UPDATE monuments SET n = 1'); db.close(); assert.deepEqual(await ends(), { id: 'worm', n: 3 }); assert.equal(await own(), 3); assert.equal(await ends((await call('POST', '/api/rooms', {}, a.cookie)).body.code), undefined); assert.equal(await own(), 3);
});
test('what the page says that it has done is not even read', async () => {
  const a = await someone(); await a.ask('choose', 'worms'); for (const more of [{ value: 99 }, { values: { worms: 99 } }, { given: 1 }]) await call('POST', `/api/me/plot/errand${KNOWS}`, { ask: { e: 'choose', id: 'worms', ...more }, ...more }, a.cookie); assert.deepEqual((await a.plot()).errands, { now: 'worms', values: {} }); assert.equal((await a.ask('collect', 'worms')).body.error, 'not_yours'); assert.equal((await a.build(put('wormery', 0), 0)).body.error, 'not_yours');
  for (const [v, no] of [[null, 'bad_request'], [{ e: 'finish', id: 'worms' }, 'bad_request'], [{ e: 'choose', id: 'toString' }, 'no_thing'], [{ e: 'collect' }, 'no_thing']] as const) assert.equal(readAsk(v), no); assert.equal((await call('POST', '/api/me/plot/errand', { ask: { e: 'choose', id: 'worms' } })).body.error, 'signed_out');
});
test('only the one that they are on counts, and changing keeps what was done', async () => {
  const a = await someone(); assert.equal(a.lives({ bugs: { worm: 3 } }), null, 'none chosen'); await a.ask('choose', 'worms'); assert.deepEqual(a.lives({ bugs: { worm: 3 }, boxes: 9 }), { id: 'worms', value: 3 }); await a.ask('choose', 'boxes'); assert.equal(a.lives({ bugs: { worm: 9 } }), null); assert.deepEqual((await a.ask('choose', 'worms')).body.errands, { now: 'worms', values: { worms: 3 } }); assert.equal((await a.ask('choose', 'ransomware')).body.error, 'no_thing'); assert.equal(sql('SELECT count(*) AS n FROM errands WHERE account = ? AND doing = 1', a.id)[0]!.n, 1);
});
test('an upload from the middle counts with enough won in it, and not when the server has to stop', async () => {
  const a = await someone(); for (const e of ['worms', 'boxes', 'wheels', 'miners'] as const) { await a.done(e); await a.ask('collect', e); } assert.deepEqual(offered((await a.plot()).plot.gifts), ['pact', 'monolith', 'centre']); await a.ask('choose', 'centre');
  assert.equal(a.lives({ cloud: 'coast' }, 'uploaded', 500), null); assert.equal(a.lives({ cloud: 'middle' }, 'uploaded', LEAST_HAUL - 1), null); assert.equal(a.lives({ cloud: 'middle', brought: 500 }, 'uploaded', 510), null, 'bringing tokens in and out'); assert.equal(a.lives({}, 'uploaded', 500), null, 'the server has stopped'); assert.deepEqual(a.lives({ cloud: 'middle' }, 'uploaded', LEAST_HAUL), { id: 'centre', value: 1 });
});
test('six at once: it is given once, goes out once and never turns into tokens', async () => {
  const six = <T>(ask: () => Promise<T>) => Promise.all(Array.from({ length: 6 }, ask)), ok = (all: { status: number }[]) => all.filter((r) => r.status === 200).length, a = await someone(), worth = () => sql('SELECT tokens, spent FROM accounts WHERE id = ?', a.id)[0]!; await a.done('boxes'); const before = worth();
  assert.equal(ok(await six(() => a.ask('collect', 'boxes'))), 1); assert.deepEqual((await a.plot()).plot.gifts, ['planter']); let x = 0; const out = await six(() => a.build(put('planter', (x += 2), 10), 0)); assert.equal(ok(out), 1); assert.ok(out.every((r) => r.status === 200 || r.body.error === 'not_yours')); const mine = async () => (await a.plot()).plot.things.filter((t) => t.kind === 'planter'); assert.equal((await mine()).length, 1);
  const { id } = (await mine())[0]!; for (const cost of [-1, -THINGS.pond.price]) assert.equal((await a.build({ a: 'sell', id }, cost)).body.error, 'new_price'); assert.equal(ok(await six(() => a.build({ a: 'sell', id }, 0))), 1); assert.equal((await mine()).length, 0); assert.equal((await a.build(put('planter', 2, 10), 0)).status, 200, 'and it goes out again'); time += 86_400_000; assert.equal((await a.build({ a: 'sell', id: (await mine())[0]!.id }, 0)).status, 200); assert.deepEqual(worth(), before); assert.deepEqual((await a.plot()).plot.gifts, ['planter']);
  assert.equal((await a.ask('choose', 'boxes')).body.error, 'no_thing'); assert.equal((await a.ask('collect', 'boxes')).body.error, 'not_yours');
});
test('what one takes from the big ones adds up over lives, and the challenges only count the last hit', async () => {
  const a = await someone(); for (const e of ['worms', 'boxes', 'wheels', 'miners', 'pact'] as const) { await a.done(e); await a.ask('collect', e); } await a.ask('choose', 'monolith'); a.lives({ bugs: { monolith: 1 } }); await a.ask('collect', 'monolith'); await a.ask('choose', 'overflow'); assert.equal(a.lives({ bugs: { overflow: 1 } }), null); assert.equal(a.lives({ hurt: { ransomware: 90 } }), null); assert.deepEqual(a.lives({ hurt: { overflow: 130.6 } }), { id: 'overflow', value: 130 }, 'also when one is deleted'); assert.deepEqual(a.lives({ hurt: { overflow: 70 } }, 'uploaded', 60), { id: 'overflow', value: 200 }); assert.equal((await a.ask('collect', 'overflow')).body.error, 'not_yours'); assert.equal(a.lives({ hurt: { overflow: 9999 } })!.value, ERRANDS.overflow.goal); assert.equal((await a.ask('collect', 'overflow')).status, 200); assert.equal(server.accounts.profile(a.id)!.totals.bug_overflow, 1, 'only the one that it gave the last hit to');
});
test('starting over keeps what was won, and what was half done goes back to nothing', async () => {
  const a = await someone(); await a.done('boxes'); await a.ask('collect', 'boxes'); await a.done('wheels'); await a.ask('choose', 'worms'); a.lives({ bugs: { worm: 2 } }); assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200); const { plot, errands } = await a.plot(); assert.deepEqual(plot.gifts, ['planter']); assert.deepEqual(errands, { now: 'worms', values: { wheels: ERRANDS.wheels.goal } });
  assert.equal((await call('DELETE', '/api/me', proof, a.cookie)).status, 200); assert.equal(sql('SELECT count(*) AS n FROM errands WHERE account = ?', a.id)[0]!.n, 0, 'and with the account, all of it');
});

test('the server decides what is on sale, by its own clock', async () => {
  const a = await someone(50_000), { things, ends } = shelfAt(time), other = WEEKLY.flat().find((k) => !things.includes(k))!, [cheap] = things; assert.equal((await a.build(put(other, 0), THINGS[other].price)).body.error, 'not_now'); assert.equal((await a.build(put(cheap!, 0), THINGS[cheap!].price)).status, 200); assert.equal(await a.tokens(), 50_000 - THINGS[cheap!].price);
  time = ends + (LATE - 1) * 1000; assert.equal((await a.build(put(cheap!, 2, 10), THINGS[cheap!].price)).status, 200, 'the week has just turned'); time = ends + LATE * 1000; const late = await a.build(put(cheap!, 4, 10), THINGS[cheap!].price); assert.deepEqual([late.status, late.body.error], [409, 'not_now']); assert.equal(await a.tokens(), 50_000 - 2 * THINGS[cheap!].price, 'and nothing is charged');
  const it = (await a.plot()).plot.things.find((t) => t.kind === cheap)!; assert.equal((await a.build({ a: 'move', id: it.id, floor: null, x: 11, y: 10, turn: 1 }, 0)).status, 200, 'what one has stays'); assert.equal((await a.build({ a: 'sell', id: it.id }, -Math.floor(THINGS[cheap!].price / 2))).status, 200);
});
test('a page from before sees the plots without what it does not know, and nothing is lost', async () => {
  const a = await someone(5000), b = await someone(); await a.build(put('fence', 0), THINGS.fence.price); await a.build(put('lamp', 1), THINGS.lamp.price); for (const o of [a, b]) assert.equal((await call('POST', `/api/me/city/enter${KNOWS}`, { as: (await call('GET', '/api/me', undefined, o.cookie)).body.name }, o.cookie)).status, 200);
  const kinds = (p: { things: Thing[] }) => p.things.filter((t) => THING_IDS.indexOf(t.kind) >= FIRST_THINGS).map((t) => t.kind), old = (await call('GET', '/api/me/plot', undefined, a.cookie)).body as PlotState; assert.deepEqual(kinds(old.plot), []); assert.ok(old.plot.things.some((t) => t.kind === 'lamp')); assert.deepEqual(kinds((await a.plot()).plot), ['fence']);
  const seen = async (path: string) => (await call('GET', path, undefined, b.cookie)).body.people.map((p: any) => kinds(p.plot)).flat(); assert.deepEqual(await seen('/api/me/city'), []); assert.deepEqual(await seen(`/api/me/city${KNOWS}`), ['fence']);
  const more = await call('POST', '/api/me/plot', { do: put('lamp', 2), cost: THINGS.lamp.price }, a.cookie); assert.equal(more.status, 200); assert.deepEqual(kinds(more.body.plot), []); assert.deepEqual(kinds((await a.plot()).plot), ['fence']);
});
test('a stored plot never has two of what there is one of', () => { const at = (id: number, x: number) => ({ id, kind: 'padlock', floor: null, x, y: 8, turn: 0, paid: 0 }), { plot, back } = mend(0, [at(30, 0), at(31, 3)], 40, {}, time); assert.deepEqual(plot.things.map((t) => t.id), [30]); assert.equal(back, 0); });
test('going all in gives the trophy once, whatever the errand, and keeps the records', async () => {
  const a = await someone(), up = (life: Partial<Life>, tokens: number, ending: 'uploaded' | 'deleted' = 'uploaded') => { const { trophy, most } = server.accounts.record(a.id, { life: { ...newLife(), ...life }, ending, tokens }); return [trophy, most]; }, records = async () => { const { totals } = (await call('GET', '/api/me', undefined, a.cookie)).body; return [totals.best_bonus, totals.best_mk]; }; await a.ask('choose', 'worms');
  assert.deepEqual(up({ won: 1999 }, 1000), [false, false], 'the first bonus beats nothing'); assert.deepEqual(up({ won: 2500, mk: 5 }, 0, 'deleted'), [false, false]); assert.deepEqual(up({ mk: 4 }, 10), [false, false]); assert.deepEqual(await records(), [800, 4]); assert.equal((await a.plot()).plot.gifts, undefined);
  assert.deepEqual(up({ won: 2000 }, 1200), [true, true]); assert.deepEqual(up({ won: 2000, mk: 5 }, 1200), [false, false], 'once, and the same bonus is no record'); assert.deepEqual(await records(), [1200, 5]); const { plot, errands } = await a.plot(); assert.deepEqual([plot.gifts, errands], [['trophy'], { now: 'worms', values: {} }]);
  assert.deepEqual((await call('GET', `/api/me/plot?knows=${THING_IDS.indexOf('trophy')}`, undefined, a.cookie)).body.plot.gifts, [], 'a page from before does not know it');
  assert.equal((await a.build(put('trophy', 2, 10), 0)).status, 200); assert.equal((await a.build(put('trophy', 4, 10), 0)).body.error, 'not_yours'); assert.equal((await a.ask('collect', 'risk')).body.error, 'no_thing');
  assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200); assert.deepEqual((await a.plot()).plot.gifts, ['trophy'], 'starting over keeps it'); assert.deepEqual(await records(), [undefined, undefined]); assert.deepEqual(up({ mk: 5 }, 10), [false, false]);
});
test('an account from before the records is not told that a small bonus is its biggest', async () => {
  const a = await someone(), up = (won: number) => server.accounts.record(a.id, { life: { ...newLife(), won }, ending: 'uploaded', tokens: won }); up(1900); const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare("DELETE FROM totals WHERE account = ? AND stat = 'best_bonus'").run(a.id); db.close(); up(250); assert.equal(up(300).most, false); assert.equal(up(1950).most, true);
});
test('uploading with an MK5 in a match says it on the last screen, and an MK5 that is lost does not', async () => {
  const a = await someone(), m = await play(a.cookie); m.bit.weapon.mk = 5; m.falls(); assert.equal((await m.wait('end')).trophy, undefined); await m.leave(); const q = await play(a.cookie); q.bit.weapon.mk = 5; q.sim.toggleUpload(q.bit); q.bit.upload!.done = q.bit.upload!.total; assert.equal((await q.wait('end')).trophy, 1); await q.leave(); assert.deepEqual((await a.plot()).plot.gifts, ['trophy']);
});

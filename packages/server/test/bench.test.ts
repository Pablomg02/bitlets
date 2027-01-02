import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { BENCH_LEVELS, DAILY, LEAST_HAUL, NO_BENCH, PLOT, PROTOCOL, THING_IDS, TRAIT_COST, askedFor, benchOf, fullArmor, benchLevel, newLife, newPlot, noOutfit, type Life, type Plot, type PlotState, type ServerMessage, type Thing, type TraitId, type WeaponId } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { readBenchAsk } from '../src/storage/benches.ts';
import { openDatabase } from '../src/storage/database.ts';
import { mend } from '../src/storage/plots.ts';
import { Accounts, type Outcome } from '../src/storage/accounts.ts';
import { QuickPasswords } from './quick-passwords.ts';

/* The workbench of the plot, from the request to what the weapon is on the island, and the tokens of the first upload of each day. The rules by themselves are in the tests of the shared package. */
const dir = mkdtempSync(join(tmpdir(), 'bitlets-bench-')), HOUR = 3_600_000, DAY = 24 * HOUR, NEW = PLOT.undo * 60_000, sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0, time = Math.floor(Date.now() / DAY) * DAY + HOUR;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords(), now: () => time }); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const call = async (method: string, path: string, body?: object, cookie = '') => { const r = await fetch(`http://127.0.0.1:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie }; };
const KNOWS = `?knows=${THING_IDS.length}`, proof = { password: 'correct horse' };
/** The biggest house with blades enough for any level, and a bench. */
const able = (level = 1): Plot => ({ ...newPlot(), house: 6, next: 100, things: [...Array.from({ length: 21 }, (_, i): Thing => ({ id: i + 2, kind: 'blade', floor: Math.floor(i / 7) + 1, x: i % 7, y: 0, turn: 0, paid: 3000 })), ...[0, 1].map((i): Thing => ({ id: 90 + i, kind: 'reactor', floor: null, x: i * 14, y: 14, turn: 0, paid: 12_000 })), ...(level ? [{ id: 95, kind: 'workbench', floor: null, x: 5, y: 9, turn: 0, paid: 800, ...(level > 1 ? { level } : {}) } satisfies Thing] : [])] });
const life = (o: Partial<Life> = {}): Life => ({ ...newLife(), ...o }), upload = (tokens: number, o: Partial<Outcome> = {}): Outcome => ({ life: life(), ending: 'uploaded', tokens, ...o });

async function someone(tokens = 1000, level = 1) {
  const name = `smith_${++n}`, { cookie } = await call('POST', '/api/signup', { name, ...proof, keep: true }), session = server.accounts.session(cookie.split('=')[1]!)!, id = session.account, { accounts } = server; if (tokens) accounts.refund(id, tokens);
  const plot = async () => (await call('GET', `/api/me/plot${KNOWS}`, undefined, cookie)).body as PlotState, db = () => openDatabase(dir); await plot();
  const set = (p: Plot) => { const d = db(); d.prepare('UPDATE plots SET house = ?, things = ?, next = ? WHERE account = ?').run(p.house, JSON.stringify(p.things), p.next, id); d.close(); }; set(able(level));
  /** A weapon at home, which is its number. */
  const keep = (weapon: WeaponId, trait?: TraitId, until = 0) => { const d = db(), r = Number(d.prepare("INSERT INTO stored (account, kind, item, skin, since, until, trait) VALUES (?, 'weapon', ?, 'stock', 0, ?, ?)").run(id, weapon, until, trait ?? null).lastInsertRowid); d.close(); return r; };
  const ask = (o: unknown, cost: unknown) => call('POST', `/api/me/plot/bench${KNOWS}`, { ask: o, cost }, cookie), build = (o: unknown, cost: unknown) => call('POST', `/api/me/plot${KNOWS}`, { do: o, cost }, cookie);
  return { name, cookie, id, session, plot, set, keep, ask, build, learn: (w: number) => ask({ b: 'learn', id: w }, 0), put: (w: number, trait: TraitId, cost: unknown = TRAIT_COST) => ask({ b: 'put', id: w, trait }, cost), me: () => accounts.profile(id)!, guns: () => accounts.stored(id).map((s) => [s.id, s.weapon, s.trait]) };
}
async function play(cookie: string, o: object) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok())); ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)), wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 300; i++) { const m = log.find((q) => q.t === t); if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  send({ t: 'join', v: PROTOCOL, name: 'S', look: {}, weapon: 'knife', abilities: ['dash', 'hook'], entry: 0, ...o }); const w = await wait('welcome'), room = server.rooms.rooms.get(w.room)!, p = [...room.players].find((q) => q.bit.id === w.id)!; room.sim.bugs = []; room.sim.loot = []; for (const b of room.sim.bits.filter((q) => q.bot)) room.sim.remove(b); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60 });
  return { bit: p.bit, leave: async () => { send({ t: 'leave' }); await closed; }, upload: async () => { send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit.upload; i++) await sleep(10); p.bit.upload!.done = p.bit.upload!.total; return wait('end'); } };
}

test('a weapon is taken apart, its trait goes on another one, and that one goes to the island', async () => {
  const a = await someone(), old = a.keep('shotgun', 'long'), rifle = a.keep('rifle'); assert.deepEqual((await a.plot()).bench, NO_BENCH);
  const learnt = await a.learn(old); assert.equal(learnt.status, 200); assert.deepEqual([learnt.body.bench, learnt.body.profile.stored.map((s: { id: number }) => s.id), learnt.body.profile.tokens], [{ traits: ['long'], used: null }, [rifle], 1000]);
  const done = await a.put(rifle, 'long'); assert.equal(done.status, 200); assert.deepEqual([done.body.bench, done.body.profile.tokens, a.guns()], [{ traits: ['long'], used: time }, 1000 - TRAIT_COST, [[rifle, 'rifle', 'long']]]);
  // It counts 45 more: with heavy armour and that it is 425, and with a raygun it would have been over.
  const p = await play(a.cookie, { stored: rifle }); assert.deepEqual([p.bit.weapon.id, p.bit.weapon.trait], ['rifle', 'long']); assert.deepEqual(a.guns(), [], 'it is there, and not at home'); assert.equal((await a.put(rifle, 'long')).body.error, 'not_found'); assert.equal((await a.learn(rifle)).body.error, 'not_found'); const end = await p.upload(); assert.deepEqual([end.weapon?.trait, a.guns().map((g) => g.slice(1))], ['long', [['rifle', 'long']]]); await p.leave();
});

test('what one takes in counts the trait, so armour that fitted before stays at home', async () => {
  const a = await someone(), gun = a.keep('laser', 'long'), plain = a.keep('laser'), d = openDatabase(dir), armor = Number(d.prepare("INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (?, 'armor', 'light', 'stock', 0, ?)").run(a.id, fullArmor('light').points).lastInsertRowid); d.close();
  const p = await play(a.cookie, { stored: gun, storedArmor: armor }); assert.deepEqual([p.bit.weapon.trait, p.bit.armor], ['long', null]); await p.leave(); assert.equal(a.me().storedArmor.length, 1); const q = await play(a.cookie, { stored: plain, storedArmor: armor }); assert.deepEqual([q.bit.weapon.trait, q.bit.armor?.id], [undefined, 'light']); await q.leave();
});

test('two tabs at once, or the same request twice, do it once and take the tokens once', async () => {
  const a = await someone(), x = a.keep('rifle', 'deep'), y = a.keep('smg'), z = a.keep('shotgun'), twice = <T>(f: () => Promise<T>) => Promise.all([1, 2, 3, 4].map(f)), said = (all: { body: any }[]) => all.map((r) => r.body.error ?? 'done').sort();
  assert.deepEqual(said(await twice(() => a.learn(x))), ['done', 'not_found', 'not_found', 'not_found']); assert.deepEqual(said(await twice(() => a.put(y, 'deep'))), ['done', 'not_that_weapon', 'not_that_weapon', 'not_that_weapon']); assert.equal(a.me().tokens, 1000 - TRAIT_COST);
  // Another tab that still says that it is ready.
  assert.equal((await a.put(z, 'deep')).body.error, 'bench_waits'); time += 24 * HOUR - 1; assert.equal((await a.put(z, 'deep')).body.error, 'bench_waits'); time += 1; assert.equal((await a.put(z, 'deep', TRAIT_COST - 1)).body.error, 'new_price'); assert.equal((await a.put(z, 'deep')).status, 200); assert.equal(a.me().tokens, 1000 - 2 * TRAIT_COST);
  const b = await someone(20_000), { id } = benchOf((await b.plot()).plot)!, up = said(await twice(() => b.build({ a: 'improve', id }, BENCH_LEVELS[1].price))); assert.deepEqual(up, ['done', 'new_price', 'new_price', 'new_price']); assert.deepEqual([benchLevel(benchOf((await b.plot()).plot)!), b.me().tokens], [2, 20_000 - BENCH_LEVELS[1].price]);
});

test('nothing is lost when it is refused: what the bench does not do, what is protected, or another price', async () => {
  const a = await someone(TRAIT_COST - 1), quick = a.keep('rifle', 'quick'), long = a.keep('rifle', 'long'), again = a.keep('smg', 'long'), safe = a.keep('rifle', undefined, time + DAY), plain = a.keep('raygun'), other = await someone(), theirs = other.keep('rifle', 'deep');
  assert.equal((await a.learn(quick)).body.error, 'not_that_trait'); assert.equal((await a.ask({ b: 'learn', id: long }, 5)).body.error, 'new_price'); assert.equal((await a.learn(long)).status, 200); assert.equal((await a.learn(again)).body.error, 'known_trait'); assert.equal((await a.learn(theirs)).body.error, 'not_found');
  assert.equal((await a.put(safe, 'long')).body.error, 'not_that_weapon'); assert.equal((await a.put(plain, 'strong')).body.error, 'not_that_trait'); assert.equal((await a.put(plain, 'deep')).body.error, 'not_that_weapon'); assert.equal((await a.put(plain, 'long')).body.error, 'not_enough'); assert.equal((await a.plot()).bench!.used, null, 'and it does not wait for what it has not done');
  assert.deepEqual([a.guns().map((g) => g[0]), a.me().tokens, other.guns().length], [[quick, again, safe, plain], TRAIT_COST - 1, 1]); time += DAY; server.accounts.refund(a.id, 1); assert.equal((await a.put(safe, 'long')).status, 200, 'once it can be lost it is like any other');
  for (const odd of [null, 7, 'x', [], {}, { b: 'learn' }, { b: 'learn', id: '5' }, { b: 'put', id: 5 }, { b: 'put', id: 5, trait: 'toString' }, { b: 'sell', id: 5 }, { b: 'put', id: 0.5, trait: 'long' }]) { assert.equal(readBenchAsk(odd), 'bad_request'); assert.equal((await a.ask(odd, 0)).status, 400); } assert.equal((await call('POST', '/api/me/plot/bench', { ask: { b: 'learn', id: 1 }, cost: 0 })).body.error, 'signed_out');
  const none = await someone(1000, 0), gun = none.keep('rifle', 'long'); assert.equal((await none.learn(gun)).body.error, 'no_bench'); assert.equal(none.guns().length, 1);
});

test('selling the bench gives half and forgets nothing, and using it ends the ten minutes in which all comes back', async () => {
  const a = await someone(50_000, 0), rifle = a.keep('rifle'), old = a.keep('smg', 'swift'), place = { a: 'put', kind: 'workbench', floor: null, x: 5, y: 9, turn: 0 }, first = await a.build(place, 800); assert.equal(first.status, 200, first.body.error); let { id } = benchOf(first.body.plot)!; let s = await a.build({ a: 'improve', id }, 2500); s = await a.build({ a: 'improve', id }, 6000);
  const spent = () => { const d = openDatabase(dir), r = d.prepare('SELECT tokens, spent FROM accounts WHERE id = ?').get(a.id) as { tokens: number; spent: number }; d.close(); return [r.tokens, r.spent]; }; assert.deepEqual(spent(), [50_000 - 9300, 9300]); s = await a.build({ a: 'undo', n: s.body.plot.past.n }, -6000); assert.deepEqual([spent(), benchLevel(benchOf(s.body.plot)!)], [[50_000 - 3300, 3300], 2]);
  await a.learn(old); s = await a.put(rifle, 'swift'); assert.equal(s.status, 200); assert.equal((await a.build({ a: 'undo', n: s.body.plot.past.n }, -2500)).body.error, 'not_last'); assert.equal((await a.build({ a: 'sell', id }, -3300)).body.error, 'new_price'); s = await a.build({ a: 'sell', id }, -1650); assert.deepEqual(spent(), [50_000 - 1650 - TRAIT_COST, 0]); assert.deepEqual(s.body.bench, { traits: ['swift'], used: time });
  const next = a.keep('rifle'); s = await a.build(place, 800); id = benchOf(s.body.plot)!.id; assert.equal(benchLevel(benchOf(s.body.plot)!), 1); assert.equal((await a.put(next, 'swift')).body.error, 'bench_waits', 'another one does not skip the wait'); time += 16 * HOUR; assert.equal((await a.put(next, 'swift')).body.error, 'bench_waits'); assert.equal((await a.build({ a: 'improve', id }, 2500)).status, 200); assert.equal((await a.put(next, 'swift')).status, 200, 'with a better one the wait is shorter at once');
});

test('the mark of what was bought stays on a weapon with a trait, or going and coming back would go round the limit', async () => {
  const a = await someone(5000), old = a.keep('shotgun', 'long'); await a.learn(old); const outfit = { ...noOutfit(), weapon: 'rifle' as const }; assert.equal((await call('POST', '/api/me/armory', { outfit, cost: askedFor(180), as: a.name }, a.cookie)).status, 200); const gun = a.me().stored[0]!.id; await a.put(gun, 'long'); assert.equal(a.me().armory, 180);
  const p = await play(a.cookie, { stored: gun }); assert.equal(a.me().armory, 0); await p.upload(); await p.leave(); assert.deepEqual([a.me().armory, a.me().stored[0]!.trait], [180, 'long']); const q = await play(a.cookie, { stored: a.me().stored[0]!.id }); q.bit.tokens = LEAST_HAUL + 1; q.bit.life.won = LEAST_HAUL + 1; await q.upload(); await q.leave(); assert.equal(a.me().armory, 0, 'and it goes when it has won something');
});

test('a stored bench keeps its level, a page from before does not see it, and it goes with the account', async () => {
  const a = await someone(1000, 3), gun = a.keep('rifle', 'long'); await a.learn(gun); const { plot } = await a.plot(); assert.equal(benchLevel(benchOf(plot)!), 3); const before = (await call('GET', `/api/me/plot?knows=${THING_IDS.indexOf('workbench')}`, undefined, a.cookie)).body; assert.equal(benchOf(before.plot), null); assert.equal(before.waiting, 0);
  const bench = benchOf(plot)!; for (const [level, is] of [[4, 4], [5, 1], ['3', 1], [2.5, 1], [0, 1]] as const) assert.equal(benchLevel(mend(6, [{ ...bench, level }], 99, {}, time).plot.things[0]!), is); const two = mend(6, [bench, { ...bench, id: 99, x: 11 }], 100, {}, time); assert.deepEqual([two.plot.things.length, two.back], [1, 800], 'there is only one');
  assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200); assert.deepEqual((await a.plot()).bench!.traits, ['long'], 'starting over keeps it, as the rest of the plot'); assert.deepEqual((await call('GET', '/api/me/export', undefined, a.cookie)).body.benches, [{ traits: 'long', used: null }]); await call('DELETE', '/api/me', proof, a.cookie); const d = openDatabase(dir); assert.equal(d.prepare('SELECT count(*) AS n FROM benches WHERE account = ?').get(a.id)!.n, 0); d.close();
});

test('the first upload of each day gives a few more, if it has won enough, and it counts for nothing else', async () => {
  const a = await someone(0), { accounts } = server, did = (o: Outcome) => { const before = a.me().tokens, r = accounts.record(a.id, o); return [r.daily, a.me().tokens - before]; }; time = (Math.floor(time / DAY) + 1) * DAY + HOUR;
  assert.deepEqual(did(upload(LEAST_HAUL - 1)), [0, LEAST_HAUL - 1]); assert.deepEqual(did({ ...upload(500), ending: 'deleted', tokens: 0 }), [0, 0]); assert.deepEqual(did(upload(100, { life: life({ brought: 60 }) })), [0, 100], 'bringing tokens in and out'); assert.deepEqual(did(upload(100, { life: life({ handed: 60 }) })), [0, 100], 'nor those that a friend brought'); assert.deepEqual(did(upload(LEAST_HAUL)), [DAILY, LEAST_HAUL + DAILY]); assert.deepEqual(did(upload(150)), [0, 150]);
  time += DAY - 2 * HOUR; assert.equal(did(upload(150))[0], 0, 'the same day'); time += HOUR; assert.equal(did(upload(150))[0], DAILY, 'at midnight it is another one'); time -= 2 * DAY; assert.equal(did(upload(150))[0], 0, 'nor if the clock goes back'); time += 10 * DAY; const league = () => accounts.league(a.session)!.won, before = league(); assert.deepEqual(did(upload(150)), [DAILY, 150 + DAILY]); assert.equal(league() - before, 150);
  assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200); assert.equal(did(upload(150))[0], 0, 'starting over does not start the day again'); assert.equal(a.me().totals.best_upload, 150);
  // Two programs on the same file.
  time += DAY; const d = openDatabase(dir), other = new Accounts(d, () => time); assert.deepEqual([other.record(a.id, upload(60)).daily, accounts.record(a.id, upload(60)).daily], [DAILY, 0]); d.close();
});

test('it is told at the end of the match, also after winning it in things', async () => {
  time += DAY; const a = await someone(0), p = await play(a.cookie, {}); p.bit.tokens = 80; p.bit.life.won = 80; const end = await p.upload(); await p.leave(); assert.deepEqual([end.daily, end.summary.tokens, end.balance, a.me().tokens], [DAILY, 80, 80 + DAILY, 80 + DAILY]);
  const b = await someone(0), r = server.accounts.record(b.id, upload(0, { weapon: { id: 'rifle', skin: 'stock' } })); assert.deepEqual([r.daily, r.stored === undefined], [DAILY, false]);
  const c = await someone(0), own = server.accounts.record(c.id, upload(20, { life: life({ gear: 90 }), weapon: { id: 'rifle', skin: 'stock' } })); assert.equal(own.daily, 0, 'what it had brought is not won');
});

test('one life gives both a new level and the tokens of the first upload of the day, and both are saved', async () => {
  time += DAY; const a = await someone(0), p = await play(a.cookie, {}); p.bit.tokens = 80; Object.assign(p.bit.life, { won: 80, kills: 2 }); p.bit.life.weapons.knife = { seconds: 90, kills: 2, deaths: 0 }; const end = await p.upload(); await p.leave();
  // Two deletions and an upload are 120 points, and 2 and 3 for the knife.
  assert.deepEqual([end.daily, end.balance, end.levels?.account, end.levels?.weapons], [DAILY, 80 + DAILY, 2, [{ id: 'knife', level: 2 }]]); const q = await play(a.cookie, {}); assert.deepEqual([q.bit.levels?.account, q.bit.levels?.weapons.knife], [2, 2]); q.bit.tokens = 80; q.bit.life.won = 80; const next = await q.upload(); await q.leave(); assert.deepEqual([next.daily ?? 0, a.me().tokens], [0, 160 + DAILY], 'the next one is not the first');
});

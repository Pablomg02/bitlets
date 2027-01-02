import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { DAILY, PROTOCOL, type ClientMessage, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { VERSION, openDatabase } from '../src/storage/database.ts';
import { digest } from '../src/storage/passwords.ts';
import { BEFORE_CITY } from './before-city.ts';
import { BEFORE_PLOTS } from './before-plots.ts';
import { BEFORE_SHOP } from './before-shop.ts';
import { nameKey } from '../src/storage/names.ts';
import { BEFORE_NAMES } from './before-names.ts';
import { QuickPasswords } from './quick-passwords.ts';

const MINUTE = 60_000, top = mkdtempSync(join(tmpdir(), 'bitlets-claims-')), passwords = new QuickPasswords();
/** The clock of the database. Matches keep the real one. */
let time = Date.UTC(2027, 0, 1), dir = '', server: RunningServer | null = null, n = 0;
const start = async (env: Record<string, string> = {}) => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', TRUST_PROXY: '1', ...env }, dir), { now: () => time, passwords }); };
const stop = async () => { await server?.close(); server = null; };
beforeEach(async () => { await stop(); passwords.delay = 0; dir = join(top, String(++n)); await start(); });
after(async () => { await stop(); rmSync(top, { recursive: true }); });

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const rows = (sql: string) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite'), { readOnly: true }); try { return db.prepare(sql).all().map((r) => ({ ...r })) as Record<string, any>[]; } finally { db.close(); } };
const claims = () => rows('SELECT * FROM claims').length;
/** Each request comes from another address, so that nobody uses up the limits of the rest. */
const post = async (path: string, body: object) => { const r = await fetch(`http://localhost:${server!.port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++n % 250}` }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };
const signUp = (claim?: unknown, name = `person_${++n}`) => post('/api/signup', { name, password: 'correct horse', claim });

type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
/** A browser in a match. */
async function play(o: { resume?: string; cookie?: string; room?: string } = {}) {
  const ws = new WebSocket(`ws://localhost:${server!.port}/ws${o.room ? `?room=${o.room}` : ''}`, { headers: { cookie: o.cookie ?? '' } }), log: ServerMessage[] = [], closed = new Promise<number>((ok) => ws.on('close', ok));
  ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: ClientMessage) => ws.send(JSON.stringify(m)); send({ t: 'join', v: PROTOCOL, name: 'Wanderer', look: { shape: 'pill', color: 1, eyes: 'dots', hat: 'none' }, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0, ...(o.resume ? { resume: o.resume } : {}) });
  const wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 250; i++) { const m = log.find((m) => m.t === t); if (m) return m as Of<T>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  await Promise.race([wait('welcome'), wait('end')]); const welcome = log.find((m) => m.t === 'welcome') as Of<'welcome'> | undefined;
  const player = welcome && [...server!.rooms.rooms.get(welcome.room)!.players].find((p) => p.bit.id === welcome.id);
  // Somewhere quiet, so that nothing interferes.
  if (player) { const { sim } = server!.rooms.rooms.get(welcome.room)!; sim.bugs = []; sim.loot = []; sim.bits = sim.bits.filter((b) => !b.bot); Object.assign(player.bit, { x: 2820, y: 5060, shield: 60 }); }
  return { ws, log, closed, send, wait, welcome, bit: player?.bit, /** The network fails. */ drop: async () => { ws.terminate(); await closed; for (let i = 0; i < 100 && player!.ws; i++) await sleep(5); } };
}
/** Carries that much, after an eventful life. */
const rich = (p: Awaited<ReturnType<typeof play>>, tokens: number) => { p.bit!.tokens = tokens; Object.assign(p.bit!.life, { seconds: 60, kills: 3, metres: 120.5, pacts: 1, bugs: { daemon: 2 }, weapons: { raygun: { seconds: 50, kills: 3, deaths: 0 } } }); p.bit!.life.held.add('raygun:mint'); return p; };
/** Waits for the life to end, whoever gets to know. */
const ended = async (p: Awaited<ReturnType<typeof play>>) => { for (let i = 0; i < 1000 && !p.bit!.gone; i++) await sleep(10); assert.ok(p.bit!.gone); };
const upload = async (p: Awaited<ReturnType<typeof play>>) => { p.send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit!.upload; i++) await sleep(10); p.bit!.upload!.done = p.bit!.upload!.total; };

test('a guest who is playing when the server stops is told so, and keeps everything once it is back', async () => {
  const p = rich(await play(), 77.9); await stop();
  const end = await p.wait('end'); assert.deepEqual([end.how, end.cut, end.saved, end.balance, end.summary.tokens, end.summary.kills], ['uploaded', 1, false, null, 77, 3]); assert.ok(end.claim); assert.equal(await p.closed, 1012);
  await start(); assert.equal((await (await play({ resume: p.welcome!.resume })).wait('end')).claim, end.claim, 'also if the message got lost on the way');
  const { body } = await signUp(end.claim), { profile } = body;
  assert.deepEqual([body.claimed, profile.tokens, profile.totals.kills, profile.totals.metres, profile.totals.bug_daemon, profile.totals.uploads, profile.weapons[0].id, profile.collection.includes('raygun:mint')], [true, 77, 3, 121, 2, 1, 'raygun', true]);
  const late = await signUp(end.claim); assert.deepEqual([late.status, late.body.claimed, late.body.profile.tokens], [200, false, 0], 'once'); assert.equal(claims(), 0);
});

test('a guest whose connection fell before the server did finds the haul on the way back', async () => {
  // This is what happens to everybody when a proxy stops with the server.
  const p = rich(await play(), 90); await p.drop(); await stop(); await start();
  const back = await play({ resume: p.welcome!.resume }), end = await back.wait('end'); assert.equal(back.welcome, undefined, 'no new match starts'); assert.equal(await back.closed, 1000); assert.equal(server!.rooms.playerCount, 0);
  assert.deepEqual([end.how, end.saved, end.summary.tokens, end.summary.seconds, end.summary.kills, end.summary.bugs, end.summary.bestWeapon], ['uploaded', false, 90, 60, 3, 2, 'raygun']);
  assert.equal((await signUp(end.claim)).body.profile.tokens, 90); assert.ok((await play({ resume: p.welcome!.resume })).welcome, 'afterwards it is one more guest');
});

test('an upload that ends when the connection is dead and nobody has noticed is not lost', async () => {
  // The end of the match is sent, and nobody gets it. The guest comes back after the server finds out.
  const p = rich(await play(), 40); await upload(p); await ended(p); await p.drop(); const back = await play({ resume: p.welcome!.resume }), { claim, summary } = await back.wait('end');
  assert.ok(back.welcome, 'its place was kept, because it may not have known'); assert.equal(summary.tokens, 40); assert.equal((await signUp(claim)).body.profile.tokens, 40);
  // Or before, as when a phone changes networks. From that final screen it can play again.
  const q = rich(await play(), 50); await upload(q); await ended(q); const again = await play({ resume: q.welcome!.resume }), end = await again.wait('end'); assert.ok(again.welcome); assert.equal(end.summary.tokens, 50); assert.equal(again.bit!.gone, true);
  again.send({ t: 'again', entry: 0 }); await again.wait('resume'); assert.equal(again.bit!.gone, false); assert.equal((await signUp(end.claim)).body.profile.tokens, 50);
});

test('two uploads in the same connection are two hauls, and each life is found with its own token', async () => {
  const p = rich(await play(), 40); await upload(p); const first = await p.wait('end'); p.send({ t: 'again', entry: 0 }); const { resume } = await p.wait('resume'); assert.notEqual(resume, first.claim); p.log.length = 0;
  rich(p, 60); await upload(p); await ended(p); await p.drop(); const second = await (await play({ resume })).wait('end'); assert.equal(second.summary.tokens, 60);
  assert.deepEqual([(await signUp(first.claim)).body.profile.tokens, (await signUp(second.claim)).body.profile.tokens], [40, 60]);
  // While the second life goes on, its token leads to it and not to the haul of the first.
  const q = rich(await play(), 70); await upload(q); await q.wait('end'); q.send({ t: 'again', entry: 0 }); const now = (await q.wait('resume')).resume; await q.drop(); assert.equal((await play({ resume: now })).welcome?.id, q.welcome!.id);
});

test('a new account gets everything that was uploaded in several matches, each thing once', async () => {
  const p = rich(await play(), 40), ends: string[] = []; for (const n of [40, 60, 25]) { rich(p, n); p.log.length = 0; await upload(p); ends.push((await p.wait('end')).claim!); p.send({ t: 'again', entry: 0 }); await p.wait('resume'); }
  const { body } = await signUp([...ends, ends[0]]); assert.deepEqual([body.claimed, body.profile.tokens, body.profile.totals.uploads, body.profile.totals.best_upload, claims()], [true, 125, 3, 60, 0]);
  const again = (await signUp(ends)).body; assert.deepEqual([again.claimed, again.profile.tokens], [false, 0]); for (const odd of [[], {}, 7, [null, {}, [ends[0]]]]) assert.equal((await signUp(odd)).status, 200);
});

test('a guest who uploads a lot at once is told the bonus, and the account gets it', async () => {
  const p = rich(await play(), 430); p.bit!.life.won = 640; await upload(p); const end = await p.wait('end'); assert.deepEqual([end.summary.tokens, end.bonus], [430, 129]);
  const { body } = await signUp(end.claim); assert.deepEqual([body.profile.tokens, body.profile.totals.best_upload, body.profile.totals.tokens_uploaded], [559, 430, 430], 'what was won is what counts');
});

test('half of what the upgrades cost comes back to the account, and counts for nothing else', async () => {
  const p = rich(await play(), 430); p.bit!.life.won = 640; p.bit!.weapon.mk = 3; await upload(p); const end = await p.wait('end'); assert.deepEqual([end.summary.tokens, end.bonus, end.refund], [430, 129, 175]);
  const { body } = await signUp(end.claim); assert.deepEqual([body.profile.tokens, body.profile.totals.best_upload, body.profile.totals.tokens_uploaded], [734, 430, 430]);
});

test('a guest who goes all in is told about the trophy, and the account has it', async () => {
  const p = rich(await play(), 300); p.bit!.weapon.mk = 5; await upload(p); const end = await p.wait('end'); assert.equal(end.trophy, 1); const { body } = await signUp(end.claim); assert.equal(body.profile.totals.best_mk, 5);
  const q = rich(await play(), 300); await upload(q); assert.equal((await q.wait('end')).trophy, undefined);
});

test('a guest is not told about a challenge that the account would not get', async () => {
  const p = rich(await play(), 300); p.bit!.life.deals = 1; p.bit!.weapon = p.bit!.base; await upload(p); const { next } = await p.wait('end'); assert.ok(next && !['w_deep', 'w_market', 'm_deep', 'm_market'].includes(next.id));
});

test('what has expired is said even if the rest is still there', async () => {
  const p = rich(await play(), 40); await upload(p); const first = (await p.wait('end')).claim; time += 10 * MINUTE; p.send({ t: 'again', entry: 0 }); await p.wait('resume'); p.log.length = 0; rich(p, 60); await upload(p); const second = (await p.wait('end')).claim;
  time += 6 * MINUTE; const { body } = await signUp([first, second]); assert.deepEqual([body.claimed, body.profile.tokens], [false, 60]);
});

test('an upload that ends while the guest is away survives a restart too', async () => {
  const p = rich(await play(), 40); await upload(p); p.ws.terminate(); await p.closed; await ended(p);
  await stop(); await start(); assert.equal((await signUp((await (await play({ resume: p.welcome!.resume })).wait('end')).claim)).body.profile.tokens, 40);
});

test('a haul waits for fifteen minutes, which count again when the server is back', async () => {
  const early = rich(await play(), 50), late = rich(await play(), 60); await upload(early); await upload(late); const a = (await early.wait('end')).claim, b = (await late.wait('end')).claim, away = rich(await play(), 70); await away.drop();
  time += 14 * MINUTE; await stop(); time += 60 * MINUTE; await start(); time += 15 * MINUTE - 1; assert.equal((await signUp(a)).body.profile.tokens, 50);
  time += 1; const r = await signUp(b); assert.deepEqual([r.body.claimed, r.body.profile.tokens], [false, 0]);
  assert.ok((await play({ resume: away.welcome!.resume })).welcome, 'nor is it offered to someone who comes back late');
});

test('what expires is deleted within a minute, without anyone asking', async (t) => {
  await stop(); t.mock.timers.enable({ apis: ['setInterval'] }); await start();
  const p = rich(await play(), 50); await upload(p); await p.wait('end'); time += 15 * MINUTE - 1; t.mock.timers.tick(MINUTE); assert.equal(claims(), 1); time += 1; t.mock.timers.tick(MINUTE); assert.equal(claims(), 0);
  t.mock.method(console, 'error', () => {}); t.mock.method(server!.accounts.claims, 'forgetExpired', () => { throw new Error('The disk is full'); }); t.mock.timers.tick(MINUTE); assert.equal((await fetch(`http://localhost:${server!.port}/healthz`)).status, 200, 'and failing to does not stop the server'); await stop();
});

test('two people with the same claim at the same time: one gets it, and a refused sign-up does not use it up', async () => {
  const p = rich(await play(), 77); await upload(p); const { claim } = await p.wait('end'); await signUp(undefined, 'taken');
  assert.equal((await signUp(claim, 'taken')).body.error, 'name_taken'); assert.equal((await signUp(claim, '!')).body.error, 'bad_name'); assert.equal(claims(), 1);
  // While the passwords are being hashed, all of them are past the first checks.
  passwords.delay = 60; const first = signUp(undefined, 'quicker'); await sleep(15); assert.equal((await signUp(claim, 'quicker')).body.error, 'name_taken'); assert.equal((await first).status, 200); assert.equal(claims(), 1);
  const all = await Promise.all([signUp(claim, 'same_name'), signUp(claim, 'same_name'), signUp(claim), signUp(claim)]), ok = all.filter((r) => r.status === 200);
  assert.deepEqual([ok.length, ok.filter((r) => r.body.claimed).length, ok.reduce((sum, r) => sum + r.body.profile.tokens, 0)], [3, 1, 77]); assert.equal(rows('SELECT sum(tokens) AS n FROM accounts')[0]!.n, 77);
});

test('the database does not say whose a haul is, and reading it is not enough to take it', async () => {
  const p = rich(await play(), 77), away = rich(await play(), 33); await upload(p); const { claim } = await p.wait('end'); await away.drop(); await stop();
  const stored = rows('SELECT * FROM claims'); assert.equal(stored.length, 2); assert.deepEqual(rows("SELECT count(*) AS n FROM accounts")[0]!.n, 0);
  for (const r of stored) { assert.deepEqual(Object.keys(r), ['token', 'expires', 'haul']); assert.deepEqual(Object.keys(JSON.parse(r.haul)).sort(), ['bugs', 'held', 'kills', 'metres', 'pacts', 'seconds', 'tokens', 'weapons']); }
  assert.ok(stored.some((r) => r.token === digest(claim!)));
  for (const f of ['bitlets.sqlite', 'bitlets.sqlite-wal', 'telemetry.sqlite', 'telemetry.sqlite-wal'].map((f) => join(dir, f)).filter(existsSync)) for (const secret of [claim!, away.welcome!.resume, 'Wanderer', '127.0.0.1']) assert.ok(!readFileSync(f).includes(secret), `${f} has ${secret}`);
  await start(); for (const r of stored) { const got = await signUp(r.token); assert.deepEqual([got.body.claimed, got.body.profile.tokens], [false, 0]); } assert.equal(claims(), 2);
});

test('nothing is kept when there is nobody to give it to or nothing to give', async () => {
  const poor = rich(await play(), 0.9), mate = rich(await play({ room: (await post('/api/rooms', {})).body.code }), 60), a = await signUp(), owner = rich(await play({ cookie: a.cookie }), 25); await stop();
  const [x, y, z] = [await poor.wait('end'), await mate.wait('end'), await owner.wait('end')]; for (const e of [x, y, z]) { assert.equal(e.claim, undefined); assert.equal(e.cut, 1); }
  assert.deepEqual([x.saved, y.saved, z.saved, z.balance], [false, false, true, 25]); assert.equal(claims(), 0);
  await start({ ALLOW_SIGNUP: 'false' }); const p = rich(await play(), 77); await upload(p); assert.equal((await p.wait('end')).claim, undefined, 'nobody can sign up here'); assert.equal(claims(), 0);
});

test('a database from version 2 keeps everything', async () => {
  const a = await signUp(); server!.accounts.record(1, { life: { seconds: 60, kills: 3, brought: 0, metres: 100, pacts: 1, sold: 0, gear: 0, packed: 0, bugs: { daemon: 2 }, weapons: { raygun: { seconds: 60, kills: 3, deaths: 1 } }, held: new Set(['raygun:mint']) }, ending: 'uploaded', tokens: 90 }); await stop();
  const tables = () => Object.fromEntries(rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('claims', 'stored', 'challenges', 'inactive_periods', 'retention_job', 'deleted_accounts', 'host_actions', 'suggestions', 'bought', 'plots', 'seats', 'plot_reports', 'leagues', 'ranges', 'monuments', 'monument_help', 'errands', 'benches', 'resets')").map((t) => [t.name, rows(`SELECT * FROM ${t.name}`)])), old = new DatabaseSync(join(dir, 'bitlets.sqlite'));
  // Version 3 only added this table. The rest is from the ones after it.
  old.exec(BEFORE_CITY); old.exec(BEFORE_PLOTS); old.exec(BEFORE_NAMES); old.exec(BEFORE_SHOP); old.exec('DROP TABLE claims; DROP TABLE suggestions; DROP TABLE stored; DROP TABLE challenges; DROP TABLE inactive_periods; DROP TABLE retention_job; DROP TABLE deleted_accounts; DROP TABLE host_actions; ALTER TABLE accounts DROP COLUMN name_removed; ALTER TABLE reserved_names DROP COLUMN by_host; DROP INDEX reserved_names_by_end; DROP INDEX previous_recovery_by_end; CREATE TABLE protected (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, weapon TEXT NOT NULL, skin TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, weapon)) STRICT, WITHOUT ROWID; DROP INDEX two_factor_by_request; DROP INDEX accounts_by_tokens; ALTER TABLE sessions DROP COLUMN kept; ALTER TABLE accounts DROP COLUMN in_ranking; CREATE INDEX accounts_by_tokens ON accounts (tokens DESC); PRAGMA user_version = 2'); old.close(); const before = tables(); delete before.protected; assert.ok(before.accounts!.length && before.sessions!.length && before.weapon_stats!.length && before.totals!.length && before.collection!.length);
  openDatabase(dir).close(); const now = tables(); for (const r of now.sessions!) { assert.equal(r.kept, 1, 'their cookies last 60 days'); delete r.kept; } for (const r of now.accounts!) { assert.equal(r.in_ranking, 1); assert.equal(r.name_removed, null); delete r.in_ranking; delete r.name_removed; assert.equal(r.in_city, 1); delete r.in_city; assert.equal(r.barred, null); delete r.barred; assert.equal(r.progress_reset, null); delete r.progress_reset; assert.equal(r.spent, 0); delete r.spent; assert.equal(r.daily, 0); delete r.daily; assert.equal(r.name_key, nameKey(r.name)); delete r.name_key; } for (const r of before.accounts!) { delete r.last_match; delete r.idle_base; delete r.idle_charged; } const isMark = (r: { stat?: unknown }) => r.stat === 'opened'; assert.deepEqual(now.totals!.filter(isMark).map((r: { value?: unknown }) => r.value), [99], 'the menu stays as it was'); now.totals = now.totals!.filter((r: { stat?: unknown }) => !isMark(r)); assert.deepEqual(now, before); assert.equal(rows('PRAGMA user_version')[0]!.user_version, VERSION); await start();
  const me = await (await fetch(`http://localhost:${server!.port}/api/me`, { headers: { cookie: a.cookie } })).json() as any; assert.deepEqual([me.tokens, me.totals.kills], [90 + DAILY, 3]);
});
